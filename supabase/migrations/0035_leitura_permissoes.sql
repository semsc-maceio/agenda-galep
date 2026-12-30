-- ---------------------------------------------------------------------------
-- Perfil LEITURA: somente consulta.
--
-- 1. `pode_escrever()` identifica perfis autenticados que não são LEITURA.
-- 2. As policies de escrita de eventos e histórico passam a exigir escrita;
--    ocorrências e ocupações continuam sem policy de escrita (migração 0014),
--    sendo mantidas apenas pelos triggers SECURITY DEFINER.
-- 3. As RPCs `mudar_status_evento` e `atualizar_meu_perfil` também verificam
--    `pode_escrever()`, pois são SECURITY DEFINER e não passam pela RLS.
-- 4. A leitura direta de `perfis` fica restrita ao próprio usuário; a área
--    administrativa lista os demais pela RPC `listar_usuarios_admin()`, que
--    mascara SUDO como ADMIN para atores que não sejam SUDO.
-- 5. `listar_usuarios_admin()` mascara SUDO como ADMIN para atores que não
--    sejam SUDO, evitando expor o papel real na listagem de usuários.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Helper de autorização de escrita
-- ---------------------------------------------------------------------------

create or replace function public.pode_escrever() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel <> 'LEITURA'
  );
$$;

revoke all on function public.pode_escrever() from public, anon;
grant execute on function public.pode_escrever() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Policies de escrita: LEITURA não cria nem altera eventos/histórico
-- ---------------------------------------------------------------------------

drop policy if exists eventos_escrita on public.eventos;
create policy eventos_escrita on public.eventos
  for insert to authenticated
  with check (public.pode_escrever() and criado_por = auth.uid());

drop policy if exists eventos_atualizacao on public.eventos;
create policy eventos_atualizacao on public.eventos
  for update to authenticated
  using (excluido_em is null and public.pode_escrever())
  with check (public.pode_escrever());

drop policy if exists historico_escrita on public.historico_status;
create policy historico_escrita on public.historico_status
  for insert to authenticated
  with check (public.pode_escrever());

-- As tabelas derivadas evento_ocorrencias e evento_ocupacoes permanecem sem
-- policies de escrita (migração 0014); só os triggers recalculam.

-- ---------------------------------------------------------------------------
-- 3. RPCs de escrita bloqueadas para LEITURA
-- ---------------------------------------------------------------------------

create or replace function public.mudar_status_evento(
  p_evento uuid,
  p_novo public.status_evento,
  p_observacao text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  atual uuid;
begin
  if auth.uid() is null then
    raise exception 'SESSAO_AUSENTE: faça login para alterar eventos';
  end if;

  if not public.pode_escrever() then
    raise exception 'PERFIL_SOMENTE_LEITURA: perfil de leitura não pode alterar eventos';
  end if;

  -- A observação é definida ANTES do update: o gatilho registrar_historico_status
  -- dispara dentro deste mesmo UPDATE e lê a GUC neste instante.
  perform set_config('app.observacao_status',
    coalesce(nullif(trim(coalesce(p_observacao, '')), ''), ''), false);

  update public.eventos
    set status = p_novo
    where id = p_evento
      and excluido_em is null
    returning id into atual;

  if atual is null then
    raise exception 'EVENTO_INEXISTENTE: o evento não existe ou foi excluído';
  end if;

  return atual;
end;
$$;

create or replace function public.atualizar_meu_perfil(
  p_nome_completo text,
  p_cpf text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text;
  v_cpf text;
begin
  if auth.uid() is null then
    raise exception 'É necessário estar autenticado para atualizar o perfil.';
  end if;

  if not public.pode_escrever() then
    raise exception 'PERFIL_SOMENTE_LEITURA: perfil de leitura não pode atualizar o perfil.';
  end if;

  v_nome := regexp_replace(btrim(coalesce(p_nome_completo, '')), '\s{2,}', ' ', 'g');
  v_cpf := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');

  if v_nome = '' then
    raise exception 'Informe seu nome completo.';
  end if;

  if length(v_cpf) <> 11 then
    raise exception 'Informe um CPF com 11 dígitos.';
  end if;

  update public.perfis
     set nome_completo = v_nome,
         cpf = v_cpf
   where id = auth.uid();

  if not found then
    raise exception 'Perfil do usuário não encontrado.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Perfis: leitura direta restrita ao próprio usuário
-- ---------------------------------------------------------------------------
-- `perfis_admin_gerencia` era `FOR ALL`, então ADMIN conseguia consultar a
-- tabela inteira (inclusive o papel real SUDO). A listagem administrativa
-- passa a usar a RPC SECURITY DEFINER abaixo, que mascara o papel. A escrita
-- administrativa de dados do usuário continua permitida; a troca de papel
-- segue protegida pelo trigger da migração 0033.

drop policy if exists perfis_leitura_proprio on public.perfis;
create policy perfis_leitura_proprio on public.perfis
  for select to authenticated
  using (id = auth.uid());

drop policy if exists perfis_admin_gerencia on public.perfis;

drop policy if exists perfis_admin_insert on public.perfis;
create policy perfis_admin_insert on public.perfis
  for insert to authenticated
  with check (public.e_admin());

drop policy if exists perfis_admin_update on public.perfis;
create policy perfis_admin_update on public.perfis
  for update to authenticated
  using (public.e_admin())
  with check (public.e_admin());

drop policy if exists perfis_admin_delete on public.perfis;
create policy perfis_admin_delete on public.perfis
  for delete to authenticated
  using (public.e_admin());

-- ---------------------------------------------------------------------------
-- 5. Listagem segura de usuários (mascara SUDO como ADMIN para não-SUDO)
-- ---------------------------------------------------------------------------

create or replace function public.listar_usuarios_admin()
returns table (
  id uuid,
  email text,
  papel public.papel_usuario,
  nome_completo text,
  cpf text,
  identificador_doc text,
  criado_em timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.e_admin() then
    raise exception 'APENAS_ADMIN_PODE_LISTAR_USUARIOS: apenas administradores podem listar usuários.';
  end if;

  return query
  select p.id,
         p.email,
         case
           when p.papel = 'SUDO' and not public.e_sudo() then 'ADMIN'::public.papel_usuario
           else p.papel
         end,
         p.nome_completo,
         p.cpf,
         p.identificador_doc,
         p.criado_em
  from public.perfis p
  order by p.email;
end;
$$;

revoke all on function public.listar_usuarios_admin() from public, anon;
grant execute on function public.listar_usuarios_admin() to authenticated;

commit;
