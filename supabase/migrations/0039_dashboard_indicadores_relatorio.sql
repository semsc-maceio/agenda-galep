-- ---------------------------------------------------------------------------
-- 0039 — Indicadores e quebras do Relatório Anual de Eventos no dashboard
--
-- Estende a RPC `dashboard_agregados` (mesma assinatura da 0027) com:
--   * KPIs de situação, atenção e perfil (medianas, vencidos, taxa de
--     autorização, grande porte, fim de semana, qualidade dos dados);
--   * séries por mês (Jan–Dez), dia da semana, natureza e top 10 solicitantes.
--
-- Todos os cálculos respeitam os filtros globais já existentes e continuam
-- agregados no banco (sem enviar linhas de eventos ao navegador).
-- A RPC tributária não é alterada.
-- ---------------------------------------------------------------------------

begin;

drop function if exists public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean, boolean, date, date);

create or replace function public.dashboard_agregados(
  p_ano int default null,
  p_mes int default null,
  p_bairros text[] default null,
  p_status public.status_evento default null,
  p_natureza uuid default null,
  p_apenas_interdicao boolean default false,
  p_apenas_grande_porte boolean default false,
  p_data_inicio date default null,
  p_data_fim date default null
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
  if (p_data_inicio is null) <> (p_data_fim is null) then
    raise exception 'PERÍODO_INCOMPLETO' using errcode = '22023';
  end if;
  if p_data_inicio is not null and p_data_fim < p_data_inicio then
    raise exception 'PERÍODO_INVÁLIDO' using errcode = '22023';
  end if;

  -- Período do seletor (inclusivo nas duas pontas).
  if p_data_inicio is not null then
    periodo_inicio := p_data_inicio;
    periodo_fim := p_data_fim;
  elsif p_ano is not null and p_mes is not null then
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
        e.responsavel,
        e.natureza_id,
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
    -- 1. KPIs executivos e indicadores do relatório anual.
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
        )::numeric, 1) as antecedencia_media_dias,
        count(*) filter (where status = 'AUTORIZADO')::int as autorizados,
        count(*) filter (where status is null)::int as sem_status_informado,
        count(*) filter (where publico_estimado is not null)::int as publico_informado,
        coalesce(round(
          cast((percentile_cont(0.5) within group (
            order by publico_estimado::double precision
          )) as numeric), 1
        ), 0) as publico_mediano,
        coalesce(round(
          cast((percentile_cont(0.5) within group (
            order by case when solicitacao is not null and primeira_data is not null
              then (primeira_data - solicitacao)::double precision end
          )) as numeric), 1
        ), 0) as antecedencia_mediana_dias,
        count(*) filter (
          where solicitacao is not null and primeira_data is not null
            and (primeira_data - solicitacao) < 7
        )::int as pedidos_menos_7_dias,
        count(*) filter (
          where solicitacao is not null and primeira_data is not null
        )::int as pedidos_com_antecedencia,
        count(*) filter (where status = 'PENDENTE')::int as pendentes_total,
        count(*) filter (
          where status = 'PENDENTE'
            and primeira_data is not null
            and primeira_data < v_hoje
        )::int as pendentes_vencidos,
        count(*) filter (where status = 'IRREGULAR')::int as irregulares,
        count(*) filter (where status = 'INDEFERIDO')::int as indeferidos,
        count(*) filter (
          where primeira_data is not null
            and extract(isodow from primeira_data) in (6, 7)
        )::int as fim_de_semana,
        count(*) filter (where natureza_id is not null)::int as natureza_informada,
        count(*) filter (where natureza_id is null)::int as natureza_sem_informacao
      from eventos_filtrados
    ),
    kpis_percentuais as (
      select
        k.*,
        case when k.total_eventos > 0
          then round(k.autorizados * 100.0 / k.total_eventos, 1) else 0 end as taxa_autorizacao,
        case when k.pedidos_com_antecedencia > 0
          then round(k.pedidos_menos_7_dias * 100.0 / k.pedidos_com_antecedencia, 1) else 0 end as percentual_pedidos_menos_7_dias,
        case when k.total_eventos > 0
          then round(k.irregulares * 100.0 / k.total_eventos, 1) else 0 end as percentual_irregulares,
        case when k.total_eventos > 0
          then round(k.indeferidos * 100.0 / k.total_eventos, 1) else 0 end as percentual_indeferidos,
        case when k.publico_informado > 0
          then round(k.grande_porte * 100.0 / k.publico_informado, 1) else 0 end as grande_porte_percentual,
        case when k.total_eventos > 0
          then round(k.fim_de_semana * 100.0 / k.total_eventos, 1) else 0 end as percentual_fim_de_semana
      from kpis k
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
    -- 5. Sazonalidade: eventos por mês (1..12), sempre com os 12 meses.
    meses as (
      select generate_series(1, 12)::int as mes
    ),
    contagem_mes as (
      select
        extract(month from ef.primeira_data)::int as mes,
        count(*)::int as total
      from eventos_filtrados ef
      cross join params p
      where ef.primeira_data between p.periodo_inicio and p.periodo_fim
      group by 1
    ),
    por_mes as (
      select m.mes, coalesce(c.total, 0)::int as total
      from meses m
      left join contagem_mes c on c.mes = m.mes
      order by m.mes
    ),
    -- 6. Distribuição por dia da semana (1 = segunda … 7 = domingo).
    contagem_dia_semana as (
      select
        extract(isodow from ef.primeira_data)::int as dia_semana,
        count(*)::int as total
      from eventos_filtrados ef
      where ef.primeira_data is not null
      group by 1
    ),
    por_dia_semana as (
      select d.dia_semana, coalesce(c.total, 0)::int as total
      from generate_series(1, 7) as d(dia_semana)
      left join contagem_dia_semana c on c.dia_semana = d.dia_semana
      order by d.dia_semana
    ),
    -- 7. Eventos por natureza (ordenado do maior para o menor).
    por_natureza as (
      select
        coalesce(nullif(btrim(n.nome), ''), 'Não classificado') as nome,
        count(*)::int as total
      from eventos_filtrados ef
      left join public.naturezas n on n.id = ef.natureza_id
      group by 1
      order by total desc, nome
    ),
    -- 8. Top 10 solicitantes/responsáveis.
    top_solicitantes as (
      select btrim(ef.responsavel) as responsavel, count(*)::int as total
      from eventos_filtrados ef
      where ef.responsavel is not null and btrim(ef.responsavel) <> ''
      group by 1
      order by total desc, responsavel
      limit 10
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
          'antecedenciaMediaDias', antecedencia_media_dias,
          'autorizados', autorizados,
          'semStatusInformado', sem_status_informado,
          'taxaAutorizacao', taxa_autorizacao,
          'publicoMediano', publico_mediano,
          'publicoInformado', publico_informado,
          'antecedenciaMedianaDias', antecedencia_mediana_dias,
          'pedidosComAntecedencia', pedidos_com_antecedencia,
          'pedidosMenos7Dias', pedidos_menos_7_dias,
          'percentualPedidosMenos7Dias', percentual_pedidos_menos_7_dias,
          'pendentesTotal', pendentes_total,
          'pendentesVencidos', pendentes_vencidos,
          'irregulares', irregulares,
          'percentualIrregulares', percentual_irregulares,
          'indeferidos', indeferidos,
          'percentualIndeferidos', percentual_indeferidos,
          'grandePortePercentual', grande_porte_percentual,
          'fimDeSemana', fim_de_semana,
          'percentualFimDeSemana', percentual_fim_de_semana,
          'qualidadeDados', jsonb_build_object(
            'informada', natureza_informada,
            'estimada', 0,
            'semInformacao', natureza_sem_informacao,
            'semStatusInformado', sem_status_informado
          )
        )
        from kpis_percentuais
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
      'porMes', coalesce((
        select jsonb_agg(
          jsonb_build_object('mes', mes, 'total', total)
          order by mes
        )
        from por_mes
      ), '[]'::jsonb),
      'porDiaSemana', coalesce((
        select jsonb_agg(
          jsonb_build_object('diaSemana', dia_semana, 'total', total)
          order by dia_semana
        )
        from por_dia_semana
      ), '[]'::jsonb),
      'porNatureza', coalesce((
        select jsonb_agg(
          jsonb_build_object('nome', nome, 'total', total)
          order by total desc, nome
        )
        from por_natureza
      ), '[]'::jsonb),
      'topSolicitantes', coalesce((
        select jsonb_agg(
          jsonb_build_object('responsavel', responsavel, 'total', total)
          order by total desc, responsavel
        )
        from top_solicitantes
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
        'dataInicio', p_data_inicio,
        'dataFim', p_data_fim,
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

revoke all on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean, boolean, date, date) from public, anon;

grant execute on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean, boolean, date, date) to authenticated;

commit;
