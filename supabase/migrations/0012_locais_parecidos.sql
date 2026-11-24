-- ---------------------------------------------------------------------------
-- 0012 — Locais parecidos na prévia de conflitos + exceções de local efetivas
--
-- 1. A derivação do Local passa a aplicar o catálogo `excecoes_local`, que até
--    aqui existia apenas na interface administrativa: cadastrar uma exceção
--    não mudava a chave de nenhum evento. A resolução aceita cadeias (A → B →
--    C) e vale para eventos e impedimentos.
-- 2. A chave gravada em eventos/impedimentos é recalculada agora e a cada
--    alteração do catálogo, sem depender de reeditar cada evento.
-- 3. Nova RPC `locais_parecidos_previstos` para a prévia avisar sobre grafias
--    que a normalização não uniu (ex.: BURACO DA BRUXA × BAR BURACO DA
--    BRUXA) sem transformá-las em conflito exato.
-- ---------------------------------------------------------------------------

-- Derivação pura do Local (regra da seção 6.3), sem aplicar exceções.
create or replace function public.normalizar_local(endereco text) returns text
language plpgsql stable as $$
declare
  segmentos text[];
  tokens text[];
  t text;
  proximo text;
  i int;
  j int;
  s int;
  expandidos text[] := '{}';
  abreviacao record;
begin
  segmentos := string_to_array(public.chave_comparacao(endereco), ',');

  for s in 1..coalesce(array_length(segmentos, 1), 0) loop
    tokens := regexp_split_to_array(
      btrim(regexp_replace(segmentos[s], '[.,;:()\-/\\]', ' ', 'g')), '\s+'
    );

    if expandidos <> '{}' then
      -- Do segundo segmento em diante, só um número puro é aceito (ex.: "AV. X, 100").
      foreach t in array tokens loop
        if t not in ('N', 'NO', 'SN', 'S', 'SEM', 'NUMERO') then
          exit;
        end if;
      end loop;
      if t is null or t !~ '^\d+$' then
        exit;
      end if;
    end if;

    i := 1;
    while i <= coalesce(array_length(tokens, 1), 0) loop
      t := tokens[i];
      if t = any (array['N', 'NO', 'SN', 'S', 'SEM', 'NUMERO']) then
        i := i + 1;
        continue;
      end if;
      if t = any (array['APTO', 'APARTAMENTO', 'BLOCO', 'CASA', 'SALA', 'LOJA',
                         'ANDAR', 'TERREO', 'FUNDOS', 'GALPAO', 'EDIFICIO', 'ED']) then
        exit;
      end if;

      if t ~ '^\d+$' then
        proximo := tokens[i + 1];
        if proximo is null or proximo = any (array['APTO', 'APARTAMENTO', 'BLOCO', 'CASA',
            'SALA', 'LOJA', 'ANDAR', 'TERREO', 'FUNDOS', 'GALPAO', 'EDIFICIO', 'ED'])
           or proximo ~ '^\d+$' then
          expandidos := array_append(expandidos, t);
          return array_to_string(expandidos, ' ');
        end if;
        select e.expandido into abreviacao from public.abreviacoes_logradouro e
          where e.abreviacao = t;
        expandidos := array_append(expandidos, coalesce(abreviacao.expandido, t));
        i := i + 1;
        continue;
      end if;

      select e.expandido into abreviacao from public.abreviacoes_logradouro e
        where e.abreviacao = t;
      expandidos := array_append(expandidos, coalesce(abreviacao.expandido, t));
      i := i + 1;
    end loop;
  end loop;

  return array_to_string(expandidos, ' ');
end;
$$;

-- Chave do Local com o catálogo de exceções aplicado. Origens e destinos são
-- normalizados na leitura para aceitar tanto a chave canônica quanto o texto
-- digitado no painel administrativo; a cadeia é resolvida com limite de saltos
-- para não travar em um ciclo acidental.
create or replace function public.chave_local(endereco text) returns text
language plpgsql stable as $$
declare
  chave text := public.normalizar_local(coalesce(endereco, ''));
  destino text;
  passos int := 0;
begin
  loop
    select public.normalizar_local(e.chave_destino)
      into destino
      from public.excecoes_local e
     where public.normalizar_local(e.chave_origem) = chave
     limit 1;

    exit when destino is null or destino = chave;

    chave := destino;
    passos := passos + 1;
    exit when passos >= 20;
  end loop;

  return chave;
end;
$$;

-- Recalcula as chaves gravadas. O trigger de eventos só dispara na alteração
-- das colunas de entrada; atualizar `local_chave` isoladamente é seguro. Em
-- impedimentos o trigger roda em qualquer update e carimbaria `atualizado_em`
-- em massa, por isso fica desligado durante o backfill.
update public.eventos e
   set local_chave = public.chave_local(e.endereco)
 where e.local_chave is distinct from public.chave_local(e.endereco);

alter table public.impedimentos disable trigger impedimentos_recalcular_trigger;

update public.impedimentos i
   set local_chave = public.chave_local(i.endereco_base)
 where i.local_chave is distinct from public.chave_local(i.endereco_base);

alter table public.impedimentos enable trigger impedimentos_recalcular_trigger;

-- Alterar o catálogo precisa refletir imediatamente nos eventos já gravados;
-- sem isso, a exceção só valeria para eventos novos.
create or replace function public.recalcular_chaves_por_excecao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.eventos e
     set local_chave = public.chave_local(e.endereco)
   where e.local_chave is distinct from public.chave_local(e.endereco);

  update public.impedimentos i
     set local_chave = public.chave_local(i.endereco_base)
   where i.local_chave is distinct from public.chave_local(i.endereco_base);

  return null;
end;
$$;

drop trigger if exists excecoes_local_recalcular_trigger on public.excecoes_local;

create trigger excecoes_local_recalcular_trigger
  after insert or update or delete on public.excecoes_local
  for each statement execute function public.recalcular_chaves_por_excecao();

-- Grafias que a normalização não une, mas que compartilham o mesmo período:
-- devolve os eventos candidatos para a prévia pedir confirmação humana, sem
-- tratá-los como conflito exato. Compara os tokens do Local (ignorando
-- conectivos) e aceita quando um conjunto contém o outro, o que cobre
-- "BURACO DA BRUXA" × "BAR BURACO DA BRUXA" e "DUQUE CAXIAS" × "DUQUE DE
-- CAXIAS". A chave alvo precisa ter ao menos 4 caracteres para evitar avisos
-- em termos genéricos.
create or replace function public.locais_parecidos_previstos(
  p_endereco text,
  p_periodos text[],
  p_ignorar uuid default null
)
returns table (
  evento_id uuid,
  numero_processo text,
  nome_evento text,
  status status_evento,
  endereco text,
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
  candidatos as (
    select
      e.id,
      e.numero_processo,
      e.nome_evento,
      e.status,
      e.endereco,
      e.local_chave,
      o.periodo * p.periodo as sobreposicao,
      a.chave as chave_alvo
    from public.evento_ocupacoes o
    join public.eventos e on e.id = o.evento_id
    cross join periodos p
    cross join alvo a
    where e.excluido_em is null
      and (p_ignorar is null or e.id <> p_ignorar)
      and o.periodo && p.periodo
      and not isempty(o.periodo * p.periodo)
      and e.local_chave <> a.chave
      and length(a.chave) >= 4
  ),
  comparados as (
    select
      c.*,
      array(
        select t from unnest(string_to_array(c.local_chave, ' ')) t
         where t <> '' and t not in ('DE', 'DA', 'DO', 'DAS', 'DOS', 'E')
      ) as tokens_evento,
      array(
        select t from unnest(string_to_array(c.chave_alvo, ' ')) t
         where t <> '' and t not in ('DE', 'DA', 'DO', 'DAS', 'DOS', 'E')
      ) as tokens_alvo
    from candidatos c
  )
  select distinct
    c.id,
    c.numero_processo,
    c.nome_evento,
    c.status,
    c.endereco,
    lower(c.sobreposicao) as inicio,
    upper(c.sobreposicao) as fim
  from comparados c
  where cardinality(c.tokens_evento) > 0
    and cardinality(c.tokens_alvo) > 0
    and (c.tokens_evento <@ c.tokens_alvo or c.tokens_alvo <@ c.tokens_evento)
  order by 1, 6;
$$;

revoke execute on function public.locais_parecidos_previstos(text, text[], uuid) from anon, public;
grant execute on function public.locais_parecidos_previstos(text, text[], uuid)
  to authenticated;

-- Função de trigger também não deve ser chamada direto pela API.
revoke execute on function public.recalcular_chaves_por_excecao() from anon, public;
