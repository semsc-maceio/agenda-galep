-- ---------------------------------------------------------------------------
-- Marco LGPD (Art. 46) — autoria visível, auditoria de leitura e minimização
-- do histórico de status.
--
-- 1. `autoria_evento`: resolve os e-mails de quem criou e de quem editou por
--    último o evento, sem abrir a tabela `perfis` (RLS continua restrito ao
--    próprio usuário/admin). Chamada pelo modal de detalhe.
-- 2. `historico_evento`: entrega a linha do tempo do evento para a equipe e
--    revela a observação administrativa apenas para ADMIN ou para o autor da
--    alteração. A policy de SELECT da tabela passa a refletir a mesma regra.
-- 3. `auditoria_acesso`: registra a leitura do detalhe (INSERT do próprio
--    usuário; SELECT restrito a ADMIN; sem UPDATE/DELETE).
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Autoria do evento (e-mails apenas dos autores, sem expor `perfis`)
-- ---------------------------------------------------------------------------

create or replace function public.autoria_evento(p_evento uuid)
returns table (
  criado_por_email text,
  criado_em timestamptz,
  atualizado_por_email text,
  atualizado_em timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select criador.email, e.criado_em, editor.email, e.atualizado_em
  from public.eventos e
  left join public.perfis criador on criador.id = e.criado_por
  left join public.perfis editor on editor.id = e.atualizado_por
  where e.id = p_evento
    and auth.uid() is not null;
$$;

revoke all on function public.autoria_evento(uuid) from public, anon;
grant execute on function public.autoria_evento(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Prévia de impedimento: o front avisa antes de salvar que o local está
--    bloqueado no período digitado (mesma chave de local dos eventos).
-- ---------------------------------------------------------------------------

create or replace function public.impedimentos_previstos(
  p_endereco text,
  p_periodos text[]
)
returns table (
  motivo text,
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
  )
  select distinct i.motivo, i.inicio, i.fim
  from public.impedimentos i
  cross join periodos p
  cross join alvo
  where i.ativo
    and i.local_chave = alvo.chave
    and tstzrange(i.inicio, i.fim, '[)') && p.periodo
    and not isempty(tstzrange(i.inicio, i.fim, '[)') * p.periodo)
  order by i.inicio;
$$;

revoke all on function public.impedimentos_previstos(text, text[]) from public, anon;
grant execute on function public.impedimentos_previstos(text, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Histórico de status: linha do tempo para a equipe, observação restrita
-- ---------------------------------------------------------------------------

drop policy if exists historico_leitura on public.historico_status;

create policy historico_leitura on public.historico_status
  for select to authenticated
  using (por = auth.uid() or public.e_admin());

create or replace function public.historico_evento(p_evento uuid)
returns table (
  id uuid,
  evento_id uuid,
  anterior status_evento,
  novo status_evento,
  por uuid,
  por_email text,
  em timestamptz,
  observacao text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select h.id,
         h.evento_id,
         h.anterior,
         h.novo,
         h.por,
         p.email,
         h.em,
         case
           when h.por = auth.uid() or public.e_admin() then h.observacao
           else null
         end
  from public.historico_status h
  left join public.perfis p on p.id = h.por
  where h.evento_id = p_evento
    and auth.uid() is not null
  order by h.em desc;
end;
$$;

revoke all on function public.historico_evento(uuid) from public, anon;
grant execute on function public.historico_evento(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Auditoria de leitura do detalhe (LGPD, Art. 46)
-- ---------------------------------------------------------------------------

create table if not exists public.auditoria_acesso (
  id bigint generated always as identity primary key,
  evento_id uuid not null references public.eventos (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id),
  acao text not null default 'VISUALIZAR_DETALHE',
  criado_em timestamptz not null default now()
);

create index idx_auditoria_acesso_evento
  on public.auditoria_acesso (evento_id, criado_em desc);
create index idx_auditoria_acesso_usuario
  on public.auditoria_acesso (usuario_id, criado_em desc);

alter table public.auditoria_acesso enable row level security;

-- Só o próprio usuário registra a leitura; ninguém edita nem apaga registros.
create policy auditoria_acesso_insert on public.auditoria_acesso
  for insert to authenticated
  with check (usuario_id = auth.uid());

create policy auditoria_acesso_admin on public.auditoria_acesso
  for select to authenticated
  using (public.e_admin());

revoke all on public.auditoria_acesso from anon, authenticated;
grant select, insert on public.auditoria_acesso to authenticated;
grant usage, select on sequence public.auditoria_acesso_id_seq to authenticated;

commit;
