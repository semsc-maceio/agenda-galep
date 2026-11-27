-- ---------------------------------------------------------------------------
-- Marco 15.1 — Correções do Dashboard de Inteligência Operacional
--
-- A migration 0015 criou a RPC com duas falhas de execução:
--   1. As CTEs `cartao_7dias` e `cartao_mes` referenciavam um alias
--      `contagem` inexistente (erro 42P01 em tempo de execução), o que
--      derrubava a RPC inteira e deixava KPIs/mapa/listas vazios.
--   2. As datas dos cartões eram devolvidas em DD/MM/YYYY, enquanto o
--      frontend espera ISO (YYYY-MM-DD) para montar o rótulo do período.
--
-- Esta migration recria a função com a agregação dos cartões feita em
-- subquery (uma linha por status) e mantém todo o restante do contrato:
-- filtros p_ano/p_mes/p_bairros/p_status/p_natureza, KPIs executivos,
-- tipos de espaço, top 5 locais e mapa enriquecido por bairro.
-- Nenhuma PII sai do PostgreSQL (RF-3.5).
-- ---------------------------------------------------------------------------

begin;

create or replace function public.dashboard_agregados(
  p_ano int default null,
  p_mes int default null,
  p_bairros text[] default null,
  p_status public.status_evento default null,
  p_natureza uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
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
        e.bairro_id,
        e.tipo_espaco_id,
        e.bairro_texto
      from public.eventos e
      cross join params p
      where e.excluido_em is null
        and (p.p_status is null or e.status = p.p_status)
        and (p.p_natureza is null or e.natureza_id = p.p_natureza)
        and (
          not p.filtro_bairro
          or (p.tem_bairros_selecionados
              and e.bairro_id in (
                select b.id from public.bairros b where b.chave = any (p.p_bairros)
              ))
          or ((not p.tem_bairros_selecionados) and e.bairro_id is null)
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
    -- 4. Mapa por bairro (enriquecido).
    mapa_bairros as (
      select
        b.chave,
        b.nome,
        count(distinct ef.id)::int as total,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total,
        count(*) filter (where ef.grande_porte)::int as grande_porte,
        count(*) filter (where ef.status = 'PENDENTE')::int as pendentes,
        count(*) filter (where ef.status = 'AUTORIZADO')::int as autorizados,
        (
          select ef2.local_chave
          from eventos_filtrados ef2
          where ef2.bairro_id = b.id
            and ef2.local_chave is not null
            and ef2.local_chave <> ''
          group by ef2.local_chave
          order by count(*) desc, ef2.local_chave
          limit 1
        ) as top_local
      from public.bairros b
      left join eventos_filtrados ef on ef.bairro_id = b.id
      where b.poligono_vinculado
      group by b.id, b.chave, b.nome
      order by total desc, b.chave
    ),
    sem_bairro as (
      select count(distinct id)::int as total
      from eventos_filtrados
      where bairro_id is null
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
              'topLocal', top_local
            )
            order by total desc, chave
          )
          from mapa_bairros
        ), '[]'::jsonb),
        'semBairro', (select total from sem_bairro)
      ),
      'catalogoSemPoligono', (select lista from catalogo_sem),
      'filtro', jsonb_build_object(
        'ano', p_ano,
        'mes', p_mes,
        'bairros', p_bairros,
        'status', p_status,
        'natureza', p_natureza
      )
    )
  );
end;
$$;

revoke execute on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid) from anon, public;
grant execute on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid) to authenticated;

commit;
