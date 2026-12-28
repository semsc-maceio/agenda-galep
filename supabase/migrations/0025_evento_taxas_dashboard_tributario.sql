-- ---------------------------------------------------------------------------
-- 0025 — Inteligência Tributária: múltiplas taxas por evento
--
-- Cria o enum de tipos de taxa, a tabela `evento_taxas` (uma linha por
-- evento × tipo de taxa), os índices, grants e policies de RLS (leitura para
-- authenticated; escrita restrita ao perfil administrador/gestor, via
-- public.e_admin() — no projeto o papel administrativo real é ADMIN, pois não
-- existe papel GESTOR —, seguindo o padrão de public.perfis/public.eventos).
--
-- Inclui também a RPC `dashboard_tributario`, que agrega os dados tributários
-- respeitando os mesmos filtros globais do dashboard (ano, mês, status,
-- natureza, bairros, interdição de via e grande porte). A agregação usa todos
-- os bairros do município (sem recorte geográfico fixo).
-- ---------------------------------------------------------------------------

begin;

-- 1. Enum de tipos de taxa ---------------------------------------------------
do $$
begin
  create type public.tipo_taxa_evento as enum ('SOLO', 'PUBLICIDADE', 'ISS');
exception
  when duplicate_object then null;
end $$;

-- 2. Tabela evento_taxas -----------------------------------------------------
create table if not exists public.evento_taxas (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete cascade,
  tipo_taxa public.tipo_taxa_evento not null,
  -- NULL enquanto o valor ainda não foi importado/raspado do SIAT.
  valor numeric(12, 2),
  comprovante_identificado boolean not null default true,
  fonte text not null default 'CSV/SIAT',
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint evento_taxas_evento_tipo_taxa_key unique (evento_id, tipo_taxa)
);

comment on table public.evento_taxas is
  'Taxas incidentes por evento (uma linha por evento_id × tipo_taxa).';
comment on column public.evento_taxas.valor is
  'Valor lançado no SIAT; NULL quando ainda não importado/raspado.';
comment on column public.evento_taxas.comprovante_identificado is
  'Indica se o comprovante/lançamento foi identificado no SIAT.';

-- 3. Índices -----------------------------------------------------------------
create index if not exists idx_evento_taxas_evento_id
  on public.evento_taxas (evento_id);
create index if not exists idx_evento_taxas_tipo_taxa
  on public.evento_taxas (tipo_taxa);

-- 4. Atualização automática de atualizado_em ---------------------------------
create or replace function public.atualizar_evento_taxas_timestamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

revoke execute on function public.atualizar_evento_taxas_timestamp() from public, anon;

drop trigger if exists trg_evento_taxas_atualizado_em on public.evento_taxas;
create trigger trg_evento_taxas_atualizado_em
  before update on public.evento_taxas
  for each row execute function public.atualizar_evento_taxas_timestamp();

-- 5. Grants e RLS ------------------------------------------------------------
grant select, insert, update, delete on table public.evento_taxas to authenticated;

-- O script de importação usa a service role (bypassa RLS); garante o grant
-- quando o papel existe no projeto Supabase.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select, insert, update, delete on table public.evento_taxas to service_role';
  end if;
end $$;

alter table public.evento_taxas enable row level security;

drop policy if exists evento_taxas_select on public.evento_taxas;
create policy evento_taxas_select on public.evento_taxas
  for select to authenticated
  using (true);

drop policy if exists evento_taxas_insert_admin on public.evento_taxas;
create policy evento_taxas_insert_admin on public.evento_taxas
  for insert to authenticated
  with check (public.e_admin());

drop policy if exists evento_taxas_update_admin on public.evento_taxas;
create policy evento_taxas_update_admin on public.evento_taxas
  for update to authenticated
  using (public.e_admin())
  with check (public.e_admin());

drop policy if exists evento_taxas_delete_admin on public.evento_taxas;
create policy evento_taxas_delete_admin on public.evento_taxas
  for delete to authenticated
  using (public.e_admin());

-- 6. RPC de agregação tributária --------------------------------------------
-- Mesmos parâmetros/filtros do dashboard_agregados (0023). O retorno contém
-- somente agregados; nenhuma linha de evento ou de taxa é enviada ao browser.
create or replace function public.dashboard_tributario(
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
  periodo_inicio date;
  periodo_fim date; -- inclusivo
begin
  if p_mes is not null and (p_mes < 1 or p_mes > 12) then
    raise exception 'MÊS_INVÁLIDO: %', p_mes using errcode = '22023';
  end if;
  if p_ano is not null and (p_ano < 1900 or p_ano > 2200) then
    raise exception 'ANO_INVÁLIDO: %', p_ano using errcode = '22023';
  end if;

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

revoke all on function public.dashboard_tributario(int, int, text[], public.status_evento, uuid, boolean, boolean) from public, anon;
grant execute on function public.dashboard_tributario(int, int, text[], public.status_evento, uuid, boolean, boolean) to authenticated;

commit;
