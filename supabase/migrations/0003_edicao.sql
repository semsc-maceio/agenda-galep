-- ---------------------------------------------------------------------------
-- Verificação prévia de conflitos (Marco 3, RF-2.3/RF-4.x)
--
-- Antes de salvar, o formulário envia os intervalos de ocupação calculados a
-- partir do rascunho (datas + horário + montagem/desmontagem). A função devolve
-- os eventos ativos do MESMO local cujo intervalo de ocupação se sobrepõe,
-- com o trecho exato da sobreposição. Intervalos são semiabertos [início, fim),
-- como em evento_ocupacoes.
--
-- A checagem é informativa: o conflito não impede a gravação (o evento pode
-- ser cadastrado como Pendente e resolvido depois); a interface exige que o
-- usuário confirme.
-- ---------------------------------------------------------------------------

create index if not exists idx_eventos_local_chave
  on public.eventos (local_chave)
  where excluido_em is null;

create or replace function public.conflitos_previstos(
  p_endereco text,
  p_periodos text[],
  p_ignorar uuid default null
)
returns table (
  evento_id uuid,
  numero_processo text,
  nome_evento text,
  status status_evento,
  inicio timestamptz,
  fim timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with alvo as (
    select public.chave_local(coalesce(p_endereco, '')) as chave
  ),
  periodos as (
    select unnest(p_periodos)::tstzrange as periodo
  ),
  encontros as (
    select
      e.id,
      e.numero_processo,
      e.nome_evento,
      e.status,
      o.periodo * p.periodo as sobreposicao
    from public.evento_ocupacoes o
    join public.eventos e on e.id = o.evento_id
    cross join periodos p
    cross join alvo
    where e.excluido_em is null
      and e.local_chave = alvo.chave
      and (p_ignorar is null or e.id <> p_ignorar)
      and o.periodo && p.periodo
      and not isempty(o.periodo * p.periodo)
  )
  select distinct
    en.id,
    en.numero_processo,
    en.nome_evento,
    en.status,
    lower(en.sobreposicao) as inicio,
    upper(en.sobreposicao) as fim
  from encontros en
  order by 1, 5;
$$;

revoke all on function public.conflitos_previstos(text, text[], uuid) from public;
grant execute on function public.conflitos_previstos(text, text[], uuid) to authenticated;
