-- ---------------------------------------------------------------------------
-- 0042 — Isenções no alerta de Potencial de Evasão
--
-- Recria `public.dashboard_tributario` (mesma assinatura e mesmas chaves da
-- 0041) excluindo do alerta `semTaxaLancada` os eventos isentos:
--   * naturezas religiosas (`RELIGIOSO` e variações textuais) e `CAPELINHA`;
--   * eventos infantis identificados por nome/observação/natureza contendo
--     "CRIANÇA(S)" ou "INFANTIL" (comparação sem acentos, caixa alta e
--     tolerante a variações de espaçamento entre as palavras).
--
-- A exclusão vale para o numerador e para o denominador do percentual, de
-- modo que o percentual represente apenas os eventos potencialmente sujeitos
-- à taxa. As demais chaves e cálculos da 0041 permanecem inalterados.
-- ---------------------------------------------------------------------------

begin;

drop function if exists public.dashboard_tributario(int, int, text[], public.status_evento, uuid, boolean, boolean, date, date);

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
        e.nome_evento,
        e.observacoes,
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
    -- Linhas de taxa já cruzadas com o evento/responsável/bairros filtrados.
    taxas_eventos as (
      select
        et.evento_id,
        et.tipo_taxa,
        et.valor,
        ef.responsavel,
        ef.natureza_id,
        ef.tipo_espaco_id,
        ef.primeira_data,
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
    -- Composição por tipo, sempre com as chaves conhecidas (inclusive zeros).
    tipos as (
      select * from (values
        ('SOLO'::text, 1),
        ('ISS'::text, 2),
        ('PUBLICIDADE'::text, 3),
        ('CAPELINHA'::text, 4),
        ('COMERCIO_AMBULANTE'::text, 5)
      ) as t(tipo, ordem)
    ),
    por_tipo as (
      select
        t.tipo,
        t.ordem,
        count(distinct te.evento_id)::int as quantidade,
        coalesce(sum(te.valor), 0)::numeric(14, 2) as valor
      from tipos t
      left join taxas_eventos te on te.tipo_taxa::text = t.tipo
      where t.ordem <= 3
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
        coalesce(sum(te.valor), 0)::numeric(14, 2) as valor,
        case
          when (select arrecadacao_total from kpis) > 0
            then round(
              coalesce(sum(te.valor), 0)::numeric * 100
                / (select arrecadacao_total from kpis),
              1
            )
          else 0::numeric
        end as pct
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
    ),
    -- 1. Medianas por evento e por tipo de taxa.
    mediana_eventos as (
      select coalesce(
        round(
          cast((percentile_cont(0.5) within group (order by valor_total::double precision)) as numeric),
          2
        ),
        0
      ) as arrecadacao_mediana
      from resumo_eventos
      where tem_valor
    ),
    mediana_por_tipo as (
      select
        t.tipo,
        t.ordem,
        round(
          cast((percentile_cont(0.5) within group (order by te.valor::double precision)) as numeric),
          2
        ) as valor
      from tipos t
      left join taxas_eventos te
        on te.tipo_taxa::text = t.tipo
        and te.valor is not null
      group by t.tipo, t.ordem
    ),
    -- 2. Receita por pessoa estimada (geral e por natureza).
    receita_por_pessoa as (
      select
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total,
        case
          when coalesce(sum(ef.publico_estimado), 0) > 0
            then round(
              (select arrecadacao_total from kpis) / sum(ef.publico_estimado)::numeric,
              2
            )
          else null
        end as receita
      from eventos_filtrados ef
    ),
    receita_por_pessoa_natureza as (
      select
        coalesce(nullif(btrim(n.nome), ''), 'Não classificado') as nome,
        coalesce(sum(er.valor_total), 0)::numeric(14, 2) as valor,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico,
        case
          when coalesce(sum(ef.publico_estimado), 0) > 0
            then round(
              coalesce(sum(er.valor_total), 0)::numeric
                / sum(ef.publico_estimado)::numeric,
              2
            )
          else null
        end as receita_por_pessoa
      from eventos_filtrados ef
      left join resumo_eventos er on er.evento_id = ef.id
      left join public.naturezas n on n.id = ef.natureza_id
      group by 1
      having coalesce(sum(ef.publico_estimado), 0) > 0
      order by valor desc, nome
    ),
    -- 3. Índice de concentração (bairros e contribuintes).
    bairros_ranking as (
      select
        chave,
        nome,
        eventos_tributados,
        valor,
        pct,
        row_number() over (
          order by valor desc, eventos_tributados desc, nome
        ) as ordem
      from mapa_bairros
    ),
    concentracao_bairros as (
      select
        coalesce(max(valor) filter (where ordem = 1), 0)::numeric(14, 2) as top1_valor,
        coalesce(max(nome) filter (where ordem = 1), '—') as top1_nome,
        coalesce(sum(valor) filter (where ordem <= 5), 0)::numeric(14, 2) as top5_valor
      from bairros_ranking
    ),
    contribuintes_concentracao as (
      select responsavel, valor
      from contribuintes_agregados
      where public.chave_comparacao(responsavel) <> 'NAO INFORMADO'
      order by (valor is null), valor desc nulls last, responsavel
      limit 10
    ),
    concentracao_top10 as (
      select coalesce(sum(valor), 0)::numeric(14, 2) as valor
      from contribuintes_concentracao
    ),
    concentracao_top10_nao_informado as (
      select exists (
        select 1
        from top_contribuintes
        where public.chave_comparacao(responsavel) = 'NAO INFORMADO'
      ) as inclui
    ),
    concentracao as (
      select
        cb.top1_nome,
        cb.top1_valor,
        case when k.arrecadacao_total > 0
          then round(cb.top1_valor * 100 / k.arrecadacao_total, 1)
          else 0::numeric end as top1_pct,
        cb.top5_valor,
        case when k.arrecadacao_total > 0
          then round(cb.top5_valor * 100 / k.arrecadacao_total, 1)
          else 0::numeric end as top5_pct,
        ct.valor as top10_valor,
        case when k.arrecadacao_total > 0
          then round(ct.valor * 100 / k.arrecadacao_total, 1)
          else 0::numeric end as top10_pct,
        ni.inclui as top10_inclui_nao_informado
      from kpis k
      cross join concentracao_bairros cb
      cross join concentracao_top10 ct
      cross join concentracao_top10_nao_informado ni
    ),
    -- 4. Alertas de fiscalização (separação estrita entre as duas visões).
    elegiveis_evasao as (
      select ef.id, ef.grande_porte
      from eventos_filtrados ef
      left join public.naturezas n on n.id = ef.natureza_id
      where (ef.status = 'AUTORIZADO' or ef.grande_porte)
        and not (
          public.chave_comparacao(coalesce(n.nome, '')) like '%RELIGIOS%'
          or public.chave_comparacao(coalesce(n.nome, '')) like '%CAPELINHA%'
          or public.chave_comparacao(
               concat_ws(' ', ef.nome_evento, ef.observacoes, n.nome)
             ) ~ '(CRIANCAS?|INFANTIL)'
        )
    ),
    sem_taxa_lancada_base as (
      select
        e.id,
        e.grande_porte
      from elegiveis_evasao e
      where not exists (
        select 1
        from public.evento_taxas et
        where et.evento_id = e.id
          and et.tipo_taxa::text in ('SOLO', 'ISS', 'PUBLICIDADE')
      )
    ),
    sem_taxa_lancada as (
      select
        count(*)::int as total,
        count(*) filter (where grande_porte)::int as grande_porte_qtd,
        case
          when (select count(*) from elegiveis_evasao) > 0
            then round(
              count(*) * 100.0 / (select count(*) from elegiveis_evasao),
              1
            )
          else 0::numeric
        end as pct
      from sem_taxa_lancada_base
    ),
    elegiveis_solo as (
      select ef.id, ef.interdicao_via
      from eventos_filtrados ef
      where ef.status = 'IRREGULAR' or ef.interdicao_via
    ),
    indicio_taxa_nao_cobrada as (
      select
        count(*)::int as total,
        count(*) filter (where e.interdicao_via)::int as interdicao_ativa_qtd
      from elegiveis_solo e
      where not exists (
        select 1
        from public.evento_taxas et
        where et.evento_id = e.id
          and et.tipo_taxa::text = 'SOLO'
      )
    ),
    -- 5. Sazonalidade tributária mensal (sempre 12 meses).
    meses as (
      select generate_series(1, 12)::int as mes
    ),
    sazonalidade_mes as (
      select
        extract(month from te.primeira_data)::int as mes,
        coalesce(sum(te.valor), 0)::numeric(14, 2) as valor
      from taxas_eventos te
      cross join params p
      where te.primeira_data between p.periodo_inicio and p.periodo_fim
      group by 1
    ),
    sazonalidade_tributaria as (
      select
        m.mes,
        coalesce(s.valor, 0)::numeric(14, 2) as valor
      from meses m
      left join sazonalidade_mes s on s.mes = m.mes
      order by m.mes
    ),
    -- 6. Arrecadação por natureza do evento.
    arrecadacao_natureza as (
      select
        coalesce(nullif(btrim(n.nome), ''), 'Não classificado') as nome,
        coalesce(sum(te.valor), 0)::numeric(14, 2) as valor,
        count(distinct te.evento_id)::int as eventos_tributados
      from taxas_eventos te
      left join public.naturezas n on n.id = te.natureza_id
      group by 1
    ),
    arrecadacao_natureza_pct as (
      select
        an.nome,
        an.valor,
        case when k.arrecadacao_total > 0
          then round(an.valor * 100 / k.arrecadacao_total, 1)
          else 0::numeric end as pct,
        an.eventos_tributados,
        case when an.eventos_tributados > 0
          then round(an.valor / an.eventos_tributados, 2)
          else null end as ticket_medio
      from arrecadacao_natureza an
      cross join kpis k
    ),
    -- 7. Arrecadação por tipo de espaço.
    arrecadacao_tipo_espaco as (
      select
        coalesce(nullif(btrim(esp.nome), ''), 'Não classificado') as nome,
        coalesce(sum(te.valor), 0)::numeric(14, 2) as valor,
        count(distinct te.evento_id)::int as total_eventos
      from taxas_eventos te
      left join public.tipos_espaco esp on esp.id = te.tipo_espaco_id
      group by 1
    ),
    arrecadacao_tipo_espaco_pct as (
      select
        ate.nome,
        ate.valor,
        case when k.arrecadacao_total > 0
          then round(ate.valor * 100 / k.arrecadacao_total, 1)
          else 0::numeric end as pct,
        ate.total_eventos
      from arrecadacao_tipo_espaco ate
      cross join kpis k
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
      'arrecadacaoMediana', (select arrecadacao_mediana from mediana_eventos),
      'medianaPorTipo', (
        select coalesce(jsonb_object_agg(tipo, valor), '{}'::jsonb)
        from mediana_por_tipo
      ),
      'receitaPorPessoa', (select receita from receita_por_pessoa),
      'publicoEstimadoTotal', (select publico_total from receita_por_pessoa),
      'receitaPorPessoaPorNatureza', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'nome', nome,
            'valor', valor,
            'publico', publico,
            'receitaPorPessoa', receita_por_pessoa
          )
          order by valor desc, nome
        )
        from receita_por_pessoa_natureza
      ), '[]'::jsonb),
      'concentracaoTop1BairroNome', (select top1_nome from concentracao),
      'concentracaoTop1BairroValor', (select top1_valor from concentracao),
      'concentracaoTop1BairroPct', (select top1_pct from concentracao),
      'concentracaoTop5BairrosValor', (select top5_valor from concentracao),
      'concentracaoTop5BairrosPct', (select top5_pct from concentracao),
      'concentracaoTop10ContribuintesValor', (select top10_valor from concentracao),
      'concentracaoTop10ContribuintesPct', (select top10_pct from concentracao),
      'concentracaoTop10IncluiNaoInformado', (select top10_inclui_nao_informado from concentracao),
      'semTaxaLancada', (
        select jsonb_build_object(
          'total', total,
          'pct', pct,
          'grandePorteQtd', grande_porte_qtd
        )
        from sem_taxa_lancada
      ),
      'indicioTaxaNaoCobrada', (
        select jsonb_build_object(
          'total', total,
          'interdicaoAtivaQtd', interdicao_ativa_qtd
        )
        from indicio_taxa_nao_cobrada
      ),
      'sazonalidadeTributaria', coalesce((
        select jsonb_agg(
          jsonb_build_object('mes', mes, 'valor', valor)
          order by mes
        )
        from sazonalidade_tributaria
      ), '[]'::jsonb),
      'arrecadacaoPorNatureza', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'nome', nome,
            'valor', valor,
            'pct', pct,
            'eventosTributados', eventos_tributados,
            'ticketMedio', ticket_medio
          )
          order by valor desc, nome
        )
        from arrecadacao_natureza_pct
      ), '[]'::jsonb),
      'arrecadacaoPorTipoEspaco', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'nome', nome,
            'valor', valor,
            'pct', pct,
            'totalEventos', total_eventos
          )
          order by valor desc, nome
        )
        from arrecadacao_tipo_espaco_pct
      ), '[]'::jsonb),
      'porTipo', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'tipo', tipo,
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
            'valor', valor,
            'pct', pct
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
