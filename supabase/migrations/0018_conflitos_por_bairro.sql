-- ---------------------------------------------------------------------------
-- 0018 — Prévia de conflitos por bairro (não por endereço)
--
-- A verificação prévia do cadastro de processo compara dia(s), horários e
-- BAIRRO. Antes ela comparava o Local derivado do endereço: número ou grafia
-- levemente distinta escapava da checagem e permitia registrar ocupações
-- sobrepostas no mesmo bairro.
--
-- O bairro alvo é resolvido pelo catálogo (chave ou apelido), como no trigger
-- de normalização, e comparado por `bairro_id`. Para bairros ainda não
-- catalogados, cai para a chave normalizada do texto gravado.
--
-- `locais_parecidos_previstos` e `impedimentos_previstos` continuam por
-- endereço/Local: o primeiro é um aviso de grafia e o segundo é um bloqueio
-- cadastrado por local.
-- ---------------------------------------------------------------------------

-- A assinatura muda (`p_endereco` → `p_bairro`); CREATE OR REPLACE não permite
-- renomear parâmetro de entrada, então recriamos a função.
drop function if exists public.conflitos_previstos(text, text[], uuid);

create function public.conflitos_previstos(
  p_bairro text,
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
    select
      public.chave_comparacao(coalesce(p_bairro, '')) as chave,
      (
        select b.id
        from public.bairros b
        where b.chave = public.chave_comparacao(coalesce(p_bairro, ''))
           or public.chave_comparacao(coalesce(p_bairro, '')) = any (
                select public.chave_comparacao(a) from unnest(b.apelidos) a
              )
        -- Prefere a chave exata; apelidos ficam como alternativa.
        order by (b.chave = public.chave_comparacao(coalesce(p_bairro, ''))) desc
        limit 1
      ) as bairro_id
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
      and alvo.chave <> ''
      and (
        (alvo.bairro_id is not null and e.bairro_id = alvo.bairro_id)
        or public.chave_comparacao(e.bairro_texto) = alvo.chave
      )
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

revoke all on function public.conflitos_previstos(text, text[], uuid) from public, anon;
grant execute on function public.conflitos_previstos(text, text[], uuid) to authenticated;
