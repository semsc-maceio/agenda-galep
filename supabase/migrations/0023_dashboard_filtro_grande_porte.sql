-- ---------------------------------------------------------------------------
-- 0023 — Filtro "Apenas grande porte" no dashboard_agregados
--
-- Adiciona parâmetro opcional `p_apenas_grande_porte` à RPC dashboard_agregados
-- para permitir filtrar apenas eventos de grande porte (público estimado ≥ 500).
-- O filtro combina (AND) com o existente `p_apenas_interdicao` — ambos podem
-- ser usados simultaneamente para interseção: grande porte E interdição.
--
-- Inclui índice parcial para `grande_porte = true` mantendo performance
-- quando o filtro é combinado com bairro/status/etc.
-- ---------------------------------------------------------------------------

begin;

-- 1. Índice parcial para grande_porte ativo (consultas combinadas rápidas)
create index if not exists idx_eventos_grande_porte_ativo
  on public.eventos (bairro_id)
  where excluido_em is null and grande_porte = true;

-- 2. Atualização da RPC dashboard_agregados
-- Remover assinatura antiga (6 parâmetros) para não deixar overload exposto
drop function if exists public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean);

create or replace function public.dashboard_agregados(
  p_ano int default null,
  p_mes int default null,
  p_bairros text[] default null,
  p_status public.status_evento default null,
  p_natureza uuid default null,
  p_apenas_interdicao boolean default false,
  p_apenas_grande_porte boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_hoje date := (now() at time zone 'America/Maceio')::date;
  periodo_inicio date;
  periodo_fim date; -- inclusivo
begin
  if p_mes is not null and (p_mes < 1 or p_mes > 12) then
    raise exception 'MÊS_INVÁLIDO: %', p_mes using errcode = '22023';
  end if;
  if p_ano is not null and (p_ano < 1900 or p_ano > 2200) then
    raise exception 'ANO_INVÁLIDO: %', p_ano using errcode = '22023';
  end if;

  -- Período do seletor (inclusivo nas duas pontas).
  if p_ano is not null and p_mes is not null then
    periodo_inicio := make_date(p_ano, p_mes, 1);
    periodo_fim := (periodo_inicio + interval '1 month - 1 day')::date;
  elsif p_ano is not null then
    periodo_inicio := make_date(p_ano, 1, 1);
    periodo_fim := make_date(p_ano, 12, 31);
  else
    periodo_inicio := '0001-01-01'::date;
    periodo_fim := '9999-12-31'::date;
  end if;

  return (
    with params as (
      select
        p_ano, p_mes, p_bairros, p_status, p_natureza,
        p_apenas_interdicao, p_apenas_grande_porte,
        periodo_inicio, periodo_fim,
        (p_bairros is not null) as filtro_bairro,
        (p_bairros is not null and cardinality(p_bairros) > 0) as tem_bairros_selecionados
    ),
    -- Universo dos filtros (sem período): base dos cartões e dos KPIs.
    base as (
      select
        e.id,
        e.status,
        e.publico_estimado,
        e.grande_porte,
        e.primeira_data,
        e.solicitacao,
        e.local_chave,
        e.locais_chave,
        e.bairro_id,
        e.bairros_chave,
        e.tipo_espaco_id,
        e.bairro_texto,
        e.interdicao_via
      from public.eventos e
      cross join params p
      where e.excluido_em is null
        and (p.p_status is null or e.status = p.p_status)
        and (p.p_natureza is null or e.natureza_id = p.p_natureza)
        and (not p.p_apenas_interdicao or e.interdicao_via)
        and (not p.p_apenas_grande_porte or e.grande_porte)
        and (
          not p.filtro_bairro
          or (p.tem_bairros_selecionados
              and (
                e.bairro_id in (
                  select b.id from public.bairros b where b.chave = any (p.p_bairros)
                )
                or e.bairros_chave && p.p_bairros
              ))
          or ((not p.tem_bairros_selecionados)
              and e.bairro_id is null
              and not exists (
                select 1 from public.bairros b where b.chave = any (e.bairros_chave)
              ))
        )
    ),
    -- Eventos com alguma ocorrência dentro do período selecionado.
    eventos_filtrados as (
      select b.*
      from base b
      cross join params p
      where exists (
        select 1
        from public.evento_ocorrencias o
        where o.evento_id = b.id
          and o.data between p.periodo_inicio and p.periodo_fim
      )
    ),
    -- Locais interditados no período/filtros atuais (para o mapa).
    -- Corridas contribuem com todas as vias do trajeto.
    locais_interditados as (
      select distinct local
      from eventos_filtrados ef
      cross join lateral unnest(
        case
          when cardinality(ef.locais_chave) > 0 then ef.locais_chave
          else array[ef.local_chave]
        end
      ) as l(local)
      where ef.interdicao_via
        and local is not null
        and local <> ''
    ),
    -- 1. KPIs executivos.
    kpis as (
      select
        count(*)::int as total_eventos,
        coalesce(sum(publico_estimado), 0)::bigint as publico_total,
        coalesce(sum(case when status = 'AUTORIZADO' then publico_estimado else 0 end), 0)::bigint as publico_autorizado,
        count(*) filter (where grande_porte)::int as grande_porte,
        count(*) filter (where status in ('INDEFERIDO', 'IRREGULAR'))::int as indeferido_irregular,
        count(*) filter (
          where status = 'PENDENTE'
            and primeira_data between v_hoje and v_hoje + 7
        )::int as pendentes_urgentes_7dias,
        round(avg(
          case when solicitacao is not null and primeira_data is not null
            then (primeira_data - solicitacao)
          end
        )::numeric, 1) as antecedencia_media_dias
      from eventos_filtrados
    ),
    -- 2. Distribuição por tipo de espaço.
    por_tipo_espaco as (
      select
        coalesce(te.nome, 'Não classificado') as nome,
        count(*)::int as total,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total
      from eventos_filtrados ef
      left join public.tipos_espaco te on te.id = ef.tipo_espaco_id
      group by te.id, te.nome
      order by total desc, nome
    ),
    -- 3. Top 5 locais mais demandados.
    top_locais as (
      select
        ef.local_chave,
        max(b.nome) as bairro_nome,
        count(*)::int as total,
        count(*) filter (where ef.status = 'PENDENTE')::int as pendentes,
        count(*) filter (where ef.status = 'AUTORIZADO')::int as autorizados,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total
      from eventos_filtrados ef
      left join public.bairros b on b.id = ef.bairro_id
      where ef.local_chave is not null and ef.local_chave <> ''
      group by ef.local_chave
      order by total desc, ef.local_chave
      limit 5
    ),
    -- 4. Mapa por bairro (enriquecido com contador de interdições).
    -- Um evento de trajeto conta em todos os bairros por onde passa.
    mapa_bairros as (
      select
        b.chave,
        b.nome,
        count(distinct ef.id)::int as total,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total,
        count(*) filter (where ef.grande_porte)::int as grande_porte,
        count(*) filter (where ef.status = 'PENDENTE')::int as pendentes,
        count(*) filter (where ef.status = 'AUTORIZADO')::int as autorizados,
        count(*) filter (where ef.interdicao_via)::int as interdicoes,
        (
          select ef2.local_chave
          from eventos_filtrados ef2
          where (
            ef2.bairro_id = b.id
            or b.chave = any (ef2.bairros_chave)
          )
            and ef2.local_chave is not null
            and ef2.local_chave <> ''
          group by ef2.local_chave
          order by count(*) desc, ef2.local_chave
          limit 1
        ) as top_local
      from public.bairros b
      left join eventos_filtrados ef
        on ef.bairro_id = b.id
        or b.chave = any (ef.bairros_chave)
      where b.poligono_vinculado
      group by b.id, b.chave, b.nome
      order by total desc, b.chave
    ),
    sem_bairro as (
      select count(distinct ef.id)::int as total
      from eventos_filtrados ef
      where ef.bairro_id is null
        and not exists (
          select 1 from public.bairros b where b.chave = any (ef.bairros_chave)
        )
    ),
    -- Cartões independentes do seletor de período.
    proximos7 as (
      select b.status, count(distinct b.id)::int as total
      from base b
      join public.evento_ocorrencias o on o.evento_id = b.id
      where o.data >= v_hoje and o.data < v_hoje + 7
      group by b.status
    ),
    no_mes as (
      select b.status, count(distinct b.id)::int as total
      from base b
      join public.evento_ocorrencias o on o.evento_id = b.id
      where o.data >= date_trunc('month', v_hoje)::date
        and o.data < (date_trunc('month', v_hoje) + interval '1 month')::date
      group by b.status
    ),
    ordem_status(status, ord) as (
      values
        ('PENDENTE'::public.status_evento, 1),
        ('AUTORIZADO'::public.status_evento, 2),
        ('INDEFERIDO'::public.status_evento, 3),
        ('DESISTENTE'::public.status_evento, 4),
        ('IRREGULAR'::public.status_evento, 5)
    ),
    cartao_7dias as (
      select
        coalesce(sum(p.total), 0)::int as total,
        jsonb_agg(
          jsonb_build_object('status', o.status::text, 'total', coalesce(p.total, 0))
          order by o.ord
        ) as por_status
      from ordem_status o
      left join proximos7 p on p.status = o.status
    ),
    cartao_mes as (
      select
        coalesce(sum(p.total), 0)::int as total,
        jsonb_agg(
          jsonb_build_object('status', o.status::text, 'total', coalesce(p.total, 0))
          order by o.ord
        ) as por_status
      from ordem_status o
      left join no_mes p on p.status = o.status
    ),
    catalogo_sem as (
      select coalesce(jsonb_agg(b.nome order by b.nome), '[]'::jsonb) as lista
      from public.bairros b
      where not b.poligono_vinculado
    )
    select jsonb_build_object(
      'geradoEm', to_char(now() at time zone 'America/Maceio', 'YYYY-MM-DD HH24:MI'),
      'hoje', v_hoje,
      'proximos7Dias', jsonb_build_object(
        'inicio', v_hoje,
        'fim', v_hoje + 6,
        'total', (select total from cartao_7dias),
        'porStatus', (select por_status from cartao_7dias)
      ),
      'noMes', jsonb_build_object(
        'ano', extract(year from v_hoje)::int,
        'mes', extract(month from v_hoje)::int,
        'total', (select total from cartao_mes),
        'porStatus', (select por_status from cartao_mes)
      ),
      'kpis', (
        select jsonb_build_object(
          'totalEventos', total_eventos,
          'publicoTotal', publico_total,
          'publicoAutorizado', publico_autorizado,
          'grandePorte', grande_porte,
          'indeferidoIrregular', indeferido_irregular,
          'pendentesUrgentes7Dias', pendentes_urgentes_7dias,
          'antecedenciaMediaDias', antecedencia_media_dias
        )
        from kpis
      ),
      'tiposEspaco', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'nome', nome,
            'total', total,
            'publicoTotal', publico_total
          )
        )
        from por_tipo_espaco
      ), '[]'::jsonb),
      'topLocais', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'localChave', local_chave,
            'bairroNome', bairro_nome,
            'total', total,
            'pendentes', pendentes,
            'autorizados', autorizados,
            'publicoTotal', publico_total
          )
        )
        from top_locais
      ), '[]'::jsonb),
      'mapa', jsonb_build_object(
        'porBairro', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'chave', chave,
              'nome', nome,
              'total', total,
              'publicoTotal', publico_total,
              'grandePorte', grande_porte,
              'pendentes', pendentes,
              'autorizados', autorizados,
              'interdicoes', interdicoes,
              'topLocal', top_local
            )
            order by total desc, chave
          )
          from mapa_bairros
        ), '[]'::jsonb),
        'semBairro', (select total from sem_bairro),
        'locaisInterditados', coalesce((
          select jsonb_agg(local order by local)
          from locais_interditados
        ), '[]'::jsonb)
      ),
      'catalogoSemPoligono', (select lista from catalogo_sem),
      'filtro', jsonb_build_object(
        'ano', p_ano,
        'mes', p_mes,
        'bairros', p_bairros,
        'status', p_status,
        'natureza', p_natureza,
        'apenasInterdicao', p_apenas_interdicao,
        'apenasGrandePorte', p_apenas_grande_porte
      )
    )
  );
end;
$$;

-- 3. Segurança da RPC
revoke all on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean, boolean) from public, anon;
grant execute on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean, boolean) to authenticated;

commit;