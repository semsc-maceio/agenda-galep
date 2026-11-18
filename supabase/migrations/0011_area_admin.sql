-- ---------------------------------------------------------------------------
-- Marco 8 — Administração (especificação, seção 4 e 6.2)
--
-- 1. Impedimentos: bloqueio de eventos por local e período (ex.: obras ou
--    determinação superior). Ao gravar um evento cuja ocupação se sobrepõe a
--    um impedimento ativo no mesmo local, o banco levanta IMPEDIMENTO citando
--    o motivo e o período. Também bloqueia a promoção para AUTORIZADO feita
--    depois que o impedimento passa a existir (ex.: via kanban). A importação
--    de CSV pula o bloqueio (mesmo GUC app.pular_bloqueio_autorizacao da
--    migração 0007), porque a carga histórica não deve ser refeita. A
--    integração com o kanban (impedimento como um tipo de conflito) fica para
--    a fase 2, conforme a especificação.
-- 2. Reclassificação de tipo de espaço (seção 6.3): ao alterar o catálogo, os
--    eventos existentes são reclassificados (só administradores).
-- 3. prefixos_outros: relatório dos prefixos mais frequentes classificados
--    como OUTROS, para ampliar o catálogo (seção 6.3).
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Tabela de impedimentos
-- ---------------------------------------------------------------------------

create table public.impedimentos (
  id uuid primary key default gen_random_uuid(),
  endereco_base text not null,
  local_chave text not null default '',
  motivo text not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  ativo boolean not null default true,
  criado_por uuid references public.perfis(id),
  criado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis(id),
  atualizado_em timestamptz not null default now(),
  constraint impedimentos_periodo_valido check (fim > inicio)
);

create index idx_impedimentos_local on public.impedimentos (local_chave);
create index idx_impedimentos_periodo on public.impedimentos
  using gist (tstzrange(inicio, fim, '[)'));

alter table public.impedimentos enable row level security;
create policy impedimentos_leitura on public.impedimentos
  for select to authenticated using (true);
create policy impedimentos_admin on public.impedimentos for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

-- ---------------------------------------------------------------------------
-- 2. Recálculo do impedimento: normaliza o endereço e deriva o local_chave
--    pela mesma regra dos eventos (chave_local, migração 0001)
-- ---------------------------------------------------------------------------

create function public.recalcular_impedimento() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.endereco_base := public.normalizar_texto(new.endereco_base);
  new.motivo := public.normalizar_texto(new.motivo);
  new.local_chave := public.chave_local(new.endereco_base);
  if new.local_chave = '' then
    raise exception 'IMPEDIMENTO_ENDERECO|Informe um endereço com logradouro e número válidos.';
  end if;
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(auth.uid(), new.criado_por);
  end if;
  new.atualizado_por := auth.uid();
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger impedimentos_recalcular_trigger
  before insert or update
  on public.impedimentos
  for each row execute function public.recalcular_impedimento();

-- ---------------------------------------------------------------------------
-- 3. Bloqueio de eventos em local impedido (espelha
--    verificar_autorizacao_conflitante da migração 0007).
--    Roda AFTER porque as ocupações só existem depois do recalcular_evento
--    (BEFORE). Importações pulam via GUC; mudanças de status que não entram
--    em AUTORIZADO e alterações que não mudam local/ocupação não disparam.
-- ---------------------------------------------------------------------------

create function public.verificar_impedimento() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bloqueio record;
  mudou_para_autorizado boolean;
begin
  if new.excluido_em is not null then
    return null;
  end if;

  if current_setting('app.pular_bloqueio_impedimento', true) = 'on'
     or current_setting('app.pular_bloqueio_autorizacao', true) = 'on' then
    return null;
  end if;

  mudou_para_autorizado := new.status = 'AUTORIZADO'
    and (tg_op = 'INSERT' or old.status is distinct from 'AUTORIZADO');

  if tg_op = 'UPDATE'
    and not mudou_para_autorizado
    and old.local_chave = new.local_chave
    and old.datas_texto = new.datas_texto
    and old.horario_texto = new.horario_texto
    and old.montagem_texto = new.montagem_texto
    and old.desmontagem_texto = new.desmontagem_texto
    and old.excluido_em is not distinct from new.excluido_em
  then
    return null;
  end if;

  select i.motivo, i.inicio, i.fim
    into bloqueio
  from public.evento_ocupacoes o
  join public.impedimentos i
    on i.ativo
   and i.local_chave = new.local_chave
   and tstzrange(i.inicio, i.fim, '[)') && o.periodo
  where o.evento_id = new.id
  order by i.inicio
  limit 1;

  if bloqueio is not null then
    raise exception 'IMPEDIMENTO|%|%|%',
      bloqueio.motivo,
      to_char(bloqueio.inicio at time zone 'America/Maceio', 'DD/MM/YYYY HH24:MI'),
      to_char(bloqueio.fim at time zone 'America/Maceio', 'DD/MM/YYYY HH24:MI');
  end if;

  return null;
end;
$$;

create trigger impedimento_trigger
  after insert or update on public.eventos
  for each row execute function public.verificar_impedimento();

-- ---------------------------------------------------------------------------
-- 4. Reclassificação de tipo de espaço (seção 6.3): chamada ao salvar o
--    catálogo; devolve quantos eventos mudaram de classificação.
--    tipo_espaco_id não está na lista de colunas do recalcular_evento, então
--    este UPDATE não dispara o recálculo de datas/horários.
-- ---------------------------------------------------------------------------

create function public.reclassificar_tipo_espaco() returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  alterados int;
begin
  if not public.e_admin() then
    raise exception 'Apenas administradores podem reclassificar os eventos.';
  end if;

  update public.eventos e
     set tipo_espaco_id = public.derivar_tipo_espaco(e.endereco)
   where e.excluido_em is null
     and e.tipo_espaco_id is distinct from public.derivar_tipo_espaco(e.endereco);

  get diagnostics alterados = row_count;
  return alterados;
end;
$$;

revoke all on function public.reclassificar_tipo_espaco() from public, anon;
grant execute on function public.reclassificar_tipo_espaco() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Prefixos mais frequentes classificados como OUTROS (seção 6.3): o
--    administrador amplia o catálogo de tipos de espaço a partir daqui.
-- ---------------------------------------------------------------------------

create function public.prefixos_outros(p_limite int default 15)
returns table (prefixo text, quantidade bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.e_admin() then
    raise exception 'Apenas administradores podem ver este relatório.';
  end if;

  return query
  select (string_to_array(public.chave_comparacao(e.endereco), ' '))[1] as prefixo,
         count(*) as quantidade
  from public.eventos e
  where e.tipo_espaco_id is null
    and e.excluido_em is null
  group by 1
  order by 2 desc, 1
  limit greatest(1, least(coalesce(p_limite, 15), 100));
end;
$$;

revoke all on function public.prefixos_outros(int) from public, anon;
grant execute on function public.prefixos_outros(int) to authenticated;

commit;
