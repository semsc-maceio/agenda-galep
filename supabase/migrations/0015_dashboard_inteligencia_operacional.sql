-- ---------------------------------------------------------------------------
-- Marco 15 — Dashboard de Inteligência Operacional (Feature 3+)
--
-- Enriquece a RPC `dashboard_agregados` com métricas executivas, distribuição
-- por tipo de espaço, top 5 locais e enriquecimento por bairro para o mapa.
-- Mantém todos os filtros atuais (p_ano, p_mes, p_bairros, p_status, p_natureza)
-- e a regra de não enviar PII (RF-3.5): tudo é agregado no PostgreSQL.
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_agregados(
  p_ano int default null,
  p_mes int default null,
  p_bairros text[] default null,
  p_status public.status_evento default null,
  p_natureza uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Período base do filtro (ano/mês)
  periodo_inicio date;
  periodo_fim date;
  -- Resultado final
  resultado jsonb;
begin
  -- -------------------------------------------------------------------------
  -- Determinar período do seletor (ano/mês)
  -- -------------------------------------------------------------------------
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

  -- -------------------------------------------------------------------------
  -- QUERY ÚNICA COM TODAS AS AGREGAÇÕES
  -- -------------------------------------------------------------------------
  with params as (
    select
      p_ano, p_mes, p_bairros, p_status, p_natureza,
      periodo_inicio, periodo_fim,
      (p_bairros is not null) as filtro_bairro,
      (p_bairros is not null and array_length(p_bairros, 1) > 0) as tem_bairros_selecionados
  ),
  eventos_filtrados as (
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
      b.nome as bairro_nome
    from public.eventos e
    left join public.bairros b on b.id = e.bairro_id
    cross join params p
    where e.excluido_em is null
      -- Filtro de período: eventos com alguma ocorrência no período
      and exists (
        select 1 from public.evento_ocorrencias o
        where o.evento_id = e.id
          and o.inicio <= p.periodo_fim
          and o.fim >= p.periodo_inicio
      )
      -- Filtro de status
      and (p.p_status is null or e.status = p.p_status)
      -- Filtro de natureza
      and (p.p_natureza is null or e.natureza_id = p.p_natureza)
      -- Filtro de bairros
      and (
        not p.filtro_bairro
        or (p.tem_bairros_selecionados and e.bairro_id in (select id from public.bairros where chave = any(p.p_bairros)))
        or (not p.tem_bairros_selecionados and e.bairro_id is null)
      )
  ),
  -- 1. KPIs executivos
  kpis as (
    select
      count(*)::int as total_eventos,
      coalesce(sum(publico_estimado), 0)::bigint as publico_total,
      coalesce(sum(case when status = 'AUTORIZADO' then publico_estimado else 0 end), 0)::bigint as publico_autorizado,
      count(*) filter (where grande_porte)::int as grande_porte,
      count(*) filter (where status in ('INDEFERIDO', 'IRREGULAR'))::int as indeferido_irregular,
      count(*) filter (where status = 'PENDENTE' and primeira_data <= (now() at time zone 'America/Maceio')::date + interval '7 days')::int as pendentes_urgentes_7dias,
      round(avg(case when solicitacao is not null and primeira_data is not null
        then (primeira_data - solicitacao) end)::numeric, 1) as antecedencia_media_dias
    from eventos_filtrados
  ),
  -- 2. Distribuição por tipo de espaço
  por_tipo_espaco as (
    select
      coalesce(te.nome, 'Não classificado') as nome,
      count(*)::int as total,
      coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total
    from eventos_filtrados ef
    left join public.tipos_espaco te on te.id = ef.tipo_espaco_id
    group by te.id, te.nome
    order by total desc
  ),
  -- 3. Top 5 locais mais demandados
  top_locais as (
    select
      ef.local_chave,
      b.nome as bairro_nome,
      count(*)::int as total,
      count(*) filter (where ef.status = 'PENDENTE')::int as pendentes,
      count(*) filter (where ef.status = 'AUTORIZADO')::int as autorizados,
      coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total
    from eventos_filtrados ef
    left join public.bairros b on b.id = ef.bairro_id
    where ef.local_chave is not null and ef.local_chave <> ''
    group by ef.local_chave, b.nome
    order by total desc
    limit 5
  ),
  -- 4. Mapa por bairro (enriquecido)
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
        select local_chave
        from eventos_filtrados ef2
        where ef2.bairro_id = b.id
          and ef2.local_chave is not null
          and ef2.local_chave <> ''
        group by local_chave
        order by count(*) desc
        limit 1
      ) as top_local
    from public.bairros b
    left join eventos_filtrados ef on ef.bairro_id = b.id
    where b.poligono_vinculado
    group by b.id, b.chave, b.nome
    order by total desc
  ),
  -- Eventos sem bairro reconhecido
  sem_bairro as (
    select count(distinct id)::int as total
    from eventos_filtrados
    where bairro_id is null
  ),
  -- Cartão "Próximos 7 dias" (independente do seletor de período)
  cartao_7dias as (
    select
      count(distinct e.id)::int as total,
      jsonb_agg(
        jsonb_build_object(
          'status', contagem.status,
          'total', contagem.total
        ) order by (case contagem.status
          when 'PENDENTE' then 0
          when 'AUTORIZADO' then 1
          when 'INDEFERIDO' then 2
          when 'DESISTENTE' then 3
          when 'IRREGULAR' then 4
        end)
      ) as por_status
    from public.eventos e
    join public.evento_ocorrencias o on o.evento_id = e.id
    cross join params p
    where e.excluido_em is null
      and o.inicio <= (now() at time zone 'America/Maceio')::date + interval '6 days'
      and o.fim >= (now() at time zone 'America/Maceio')::date
      and (p.p_bairros is null or (
        array_length(p.p_bairros, 1) > 0 and e.bairro_id in (select id from public.bairros where chave = any(p.p_bairros))
        or array_length(p.p_bairros, 1) = 0 and e.bairro_id is null
      ))
      and (p.p_status is null or e.status = p.p_status)
      and (p.p_natureza is null or e.natureza_id = p.p_natureza)
  ),
  -- Cartão "Eventos no mês" (independente do seletor de período)
  cartao_mes as (
    select
      count(distinct e.id)::int as total,
      jsonb_agg(
        jsonb_build_object(
          'status', contagem.status,
          'total', contagem.total
        ) order by (case contagem.status
          when 'PENDENTE' then 0
          when 'AUTORIZADO' then 1
          when 'INDEFERIDO' then 2
          when 'DESISTENTE' then 3
          when 'IRREGULAR' then 4
        end)
      ) as por_status
    from public.eventos e
    join public.evento_ocorrencias o on o.evento_id = e.id
    cross join params p
    where e.excluido_em is null
      and o.inicio <= (date_trunc('month', (now() at time zone 'America/Maceio')::date) + interval '1 month - 1 day')::date
      and o.fim >= date_trunc('month', (now() at time zone 'America/Maceio')::date)::date
      and (p.p_bairros is null or (
        array_length(p.p_bairros, 1) > 0 and e.bairro_id in (select id from public.bairros where chave = any(p.p_bairros))
        or array_length(p.p_bairros, 1) = 0 and e.bairro_id is null
      ))
      and (p.p_status is null or e.status = p.p_status)
      and (p.p_natureza is null or e.natureza_id = p.p_natureza)
  )
  -- -------------------------------------------------------------------------
  -- MONTAR JSON FINAL
  -- -------------------------------------------------------------------------
  select jsonb_build_object(
    -- Indicadores executivos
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
    -- Distribuição por tipo de espaço
    'tiposEspaco', (
      select jsonb_agg(
        jsonb_build_object(
          'nome', nome,
          'total', total,
          'publicoTotal', publico_total
        )
      )
      from por_tipo_espaco
    ),
    -- Top 5 locais
    'topLocais', (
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
    ),
    -- Mapa enriquecido
    'mapa', jsonb_build_object(
      'porBairro', (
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
          ) order by total desc
        )
        from mapa_bairros
      ),
      'semBairro', (select total from sem_bairro)
    ),
    -- Cartões existentes (mantidos para compatibilidade)
    'cartao7Dias', (
      select jsonb_build_object(
        'total', total,
        'porStatus', por_status,
        'inicio', to_char((now() at time zone 'America/Maceio')::date, 'DD/MM/YYYY'),
        'fim', to_char(((now() at time zone 'America/Maceio')::date + interval '6 days'), 'DD/MM/YYYY')
      )
      from cartao_7dias
    ),
    'cartaoNoMes', (
      select jsonb_build_object(
        'total', total,
        'porStatus', por_status,
        'ano', extract(year from date_trunc('month', (now() at time zone 'America/Maceio')::date))::int,
        'mes', extract(month from date_trunc('month', (now() at time zone 'America/Maceio')::date))::int
      )
      from cartao_mes
    ),
    -- Metadados do filtro aplicado
    'filtro', jsonb_build_object(
      'ano', p_ano,
      'mes', p_mes,
      'bairros', p_bairros,
      'status', p_status,
      'natureza', p_natureza
    )
  ) into resultado;

  return resultado;
end;
$$;

-- Revogar EXECUTE do papel anon/PUBLIC (consistente com migração 0010)
revoke execute on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid) from anon, public;

commit;