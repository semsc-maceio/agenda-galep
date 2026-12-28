-- Dashboard date-range filters for operational and tax aggregates.

begin;

drop function if exists public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean, boolean);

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

drop function if exists public.dashboard_tributario(int, int, text[], public.status_evento, uuid, boolean, boolean);

create or replace function public.dashboard_tributario(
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
    -- Universo dos filtros, mesma semântica do dashboard_agregados.
    base as (
      select
        e.id,
        e.responsavel,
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
    -- Linhas de taxa já cruzadas com o evento/responsável/bairros filtrados.
    taxas_eventos as (
      select
        et.evento_id,
        et.tipo_taxa,
        et.valor,
        ef.responsavel,
        ef.bairro_id,
        ef.bairros_chave
      from public.evento_taxas et
      join eventos_filtrados ef on ef.id = et.evento_id
    ),
    -- Um registro por evento tributado (para KPIs e contagem de múltiplas taxas).
    resumo_eventos as (
      select
        evento_id,
        count(*)::int as qtd_taxas,
        coalesce(sum(valor), 0)::numeric(14, 2) as valor_total,
        bool_or(valor is not null) as tem_valor
      from taxas_eventos
      group by evento_id
    ),
    kpis as (
      select
        (select count(*)::int from eventos_filtrados) as total_eventos,
        count(*)::int as eventos_tributados,
        coalesce(sum(valor_total), 0)::numeric(14, 2) as arrecadacao_total,
        count(*) filter (where tem_valor)::int as eventos_com_valor,
        count(*) filter (where not tem_valor)::int as eventos_pendentes,
        (select count(*)::int from taxas_eventos where valor is not null) as taxas_lancadas,
        (select count(*)::int from taxas_eventos where valor is null) as taxas_pendentes,
        count(*) filter (where qtd_taxas > 1)::int as eventos_multiplas_taxas,
        case
          when count(*) filter (where tem_valor) > 0
            then round(
              coalesce(sum(valor_total), 0)::numeric
                / nullif(count(*) filter (where tem_valor), 0),
              2
            )
          else 0::numeric
        end as arrecadacao_media
      from resumo_eventos
    ),
    -- Composição por tipo, sempre com as três chaves (inclusive zeros).
    tipos as (
      select * from (values
        ('SOLO'::public.tipo_taxa_evento, 1),
        ('ISS'::public.tipo_taxa_evento, 2),
        ('PUBLICIDADE'::public.tipo_taxa_evento, 3)
      ) as t(tipo, ordem)
    ),
    por_tipo as (
      select
        t.tipo,
        t.ordem,
        count(distinct te.evento_id)::int as quantidade,
        coalesce(sum(te.valor), 0)::numeric(14, 2) as valor
      from tipos t
      left join taxas_eventos te on te.tipo_taxa = t.tipo
      group by t.tipo, t.ordem
    ),
    -- Maiores contribuintes/requerentes: agrega por responsável.
    contribuintes_agregados as (
      select
        te.responsavel,
        count(distinct te.evento_id)::int as eventos,
        jsonb_agg(distinct te.tipo_taxa::text order by te.tipo_taxa::text) as taxas,
        case
          when count(te.valor) > 0 then sum(te.valor)::numeric(14, 2)
          else null
        end as valor
      from taxas_eventos te
      group by te.responsavel
    ),
    top_contribuintes as (
      select
        responsavel,
        eventos,
        taxas,
        valor,
        row_number() over (
          order by (valor is null), valor desc nulls last, responsavel
        ) as ordem
      from contribuintes_agregados
      order by ordem
      limit 10
    ),
    -- Mapa/ranking por bairro: todos os bairros do município com polígono.
    -- Eventos de trajeto contam em cada bairro por onde passam (mesma regra
    -- do mapa operacional).
    mapa_bairros as (
      select
        b.chave,
        b.nome,
        count(distinct te.evento_id)::int as eventos_tributados,
        coalesce(sum(te.valor), 0)::numeric(14, 2) as valor
      from public.bairros b
      left join taxas_eventos te
        on te.bairro_id = b.id
        or b.chave = any (te.bairros_chave)
      where b.poligono_vinculado
      group by b.id, b.chave, b.nome
    ),
    sem_bairro as (
      select count(distinct te.evento_id)::int as total
      from taxas_eventos te
      where te.bairro_id is null
        and not exists (
          select 1 from public.bairros b where b.chave = any (te.bairros_chave)
        )
    )
    select jsonb_build_object(
      'geradoEm', to_char(now() at time zone 'America/Maceio', 'YYYY-MM-DD HH24:MI'),
      'totalEventos', (select total_eventos from kpis),
      'eventosTributados', (select eventos_tributados from kpis),
      'arrecadacaoTotal', (select arrecadacao_total from kpis),
      'eventosComValor', (select eventos_com_valor from kpis),
      'eventosPendentes', (select eventos_pendentes from kpis),
      'taxasLancadas', (select taxas_lancadas from kpis),
      'taxasPendentes', (select taxas_pendentes from kpis),
      'eventosComMultiplasTaxas', (select eventos_multiplas_taxas from kpis),
      'arrecadacaoMedia', (select arrecadacao_media from kpis),
      'porTipo', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'tipo', tipo::text,
            'quantidade', quantidade,
            'valor', valor
          )
          order by ordem
        )
        from por_tipo
      ), '[]'::jsonb),
      'topContribuintes', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'responsavel', responsavel,
            'eventos', eventos,
            'taxas', taxas,
            'valor', valor
          )
          order by ordem
        )
        from top_contribuintes
      ), '[]'::jsonb),
      'bairros', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'chave', chave,
            'nome', nome,
            'eventosTributados', eventos_tributados,
            'valor', valor
          )
          order by valor desc, eventos_tributados desc, nome
        )
        from mapa_bairros
      ), '[]'::jsonb),
      'semBairro', (select total from sem_bairro),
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

revoke all on function public.dashboard_tributario(int, int, text[], public.status_evento, uuid, boolean, boolean, date, date) from public, anon;

grant execute on function public.dashboard_tributario(int, int, text[], public.status_evento, uuid, boolean, boolean, date, date) to authenticated;

commit;
