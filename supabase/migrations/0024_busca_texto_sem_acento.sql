-- ---------------------------------------------------------------------------
-- 0024 — Busca textual sem acentos
--
-- A coluna `busca_texto` já era derivada pelo trigger `recalcular_evento`,
-- mas com `chave_comparacao` (caixa alta). A busca do front usa `ilike`, que
-- ignora caixa, porém não ignora acentos: procurar "jaraguá" não encontrava
-- "JARAGUA". Esta migração:
--
--   1. garante a extensão `unaccent` e a função imutável `public.f_unaccent`;
--   2. cria `public.normalizar_busca` (minúsculo, sem acentos, espaços únicos);
--   3. mantém `busca_texto` normalizado em todo INSERT/UPDATE, inclusive nos
--      eventos criados/importados pelo front (o trigger roda depois do
--      `recalcular_evento_trigger`, que é o dono dos demais campos derivados);
--   4. refaz o backfill das linhas existentes;
--   5. garante o índice GIN trigram quando `pg_trgm` está disponível.
-- ---------------------------------------------------------------------------

begin;

create extension if not exists unaccent;
create extension if not exists pg_trgm;

-- `unaccent` é stable (depende do dicionário), mas o dicionário não muda em
-- runtime. A versão imutável é a forma recomendada para uso em índices.
create or replace function public.f_unaccent(p_texto text)
returns text
language sql
immutable
parallel safe
set search_path = public, extensions, pg_temp
as $$
  select unaccent(coalesce(p_texto, ''))
$$;

comment on function public.f_unaccent(text) is
  'Remove acentos de um texto; versão imutável para uso em índices e triggers.';

-- Forma canônica da coluna `busca_texto`: minúsculo, sem acentos, sem espaços
-- nas pontas e com espaços internos reduzidos a um.
create or replace function public.normalizar_busca(p_texto text)
returns text
language sql
immutable
parallel safe
set search_path = public, pg_temp
as $$
  select lower(regexp_replace(btrim(public.f_unaccent(coalesce(p_texto, ''))), '\s{2,}', ' ', 'g'))
$$;

comment on function public.normalizar_busca(text) is
  'Normaliza texto para busca: minúsculo, sem acentos e com espaços únicos.';

-- Trigger dedicado: roda depois de `recalcular_evento_trigger` (ordem
-- alfabética dos triggers BEFORE) e sobrescreve `busca_texto` com a forma
-- minúscula/sem acentos. Assim o cadastro manual, a edição e a importação
-- continuam enviando apenas os campos digitados; o banco deriva a busca.
create or replace function public.recalcular_busca_texto()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.busca_texto := public.normalizar_busca(concat_ws(' ',
    new.numero_processo,
    to_char(new.solicitacao, 'DD/MM/YYYY'),
    new.nome_evento,
    new.responsavel,
    new.endereco,
    new.bairro_texto,
    new.datas_texto,
    new.horario_texto,
    case when new.montagem_texto <> '' then new.montagem_texto else null end,
    case when new.desmontagem_texto <> '' then new.desmontagem_texto else null end,
    (select n.nome from public.naturezas n where n.id = new.natureza_id),
    new.status::text,
    case when new.publico_estimado is not null then new.publico_estimado::text else null end,
    new.observacoes,
    case when new.interdicao_via then 'INTERDICAO_VIA' else null end
  ));
  return new;
end;
$$;

drop trigger if exists zz_recalcular_busca_texto on public.eventos;
create trigger zz_recalcular_busca_texto
  before insert or update on public.eventos
  for each row execute function public.recalcular_busca_texto();

-- Backfill: recalcula a partir dos campos de origem, não apenas do texto já
-- gravado. Atualiza somente as linhas divergentes.
with calculado as (
  select
    e.id,
    public.normalizar_busca(concat_ws(' ',
      e.numero_processo,
      to_char(e.solicitacao, 'DD/MM/YYYY'),
      e.nome_evento,
      e.responsavel,
      e.endereco,
      e.bairro_texto,
      e.datas_texto,
      e.horario_texto,
      case when e.montagem_texto <> '' then e.montagem_texto else null end,
      case when e.desmontagem_texto <> '' then e.desmontagem_texto else null end,
      (select n.nome from public.naturezas n where n.id = e.natureza_id),
      e.status::text,
      case when e.publico_estimado is not null then e.publico_estimado::text else null end,
      e.observacoes,
      case when e.interdicao_via then 'INTERDICAO_VIA' else null end
    )) as novo
  from public.eventos e
)
update public.eventos e
set busca_texto = c.novo
from calculado c
where e.id = c.id
  and e.busca_texto is distinct from c.novo;

-- Índice trigram para `ilike '%termo%'`. Se a extensão não existir, a
-- migração continua (a busca funciona, apenas sem o índice).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_trgm') then
    execute 'create index if not exists idx_eventos_busca_trgm '
         || 'on public.eventos using gin (busca_texto gin_trgm_ops)';
  end if;
end $$;

revoke execute on function public.recalcular_busca_texto() from anon, public;

commit;
