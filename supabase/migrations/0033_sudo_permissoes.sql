-- ---------------------------------------------------------------------------
-- Perfil SUDO: todos os privilégios de ADMIN e exclusividade para gerenciar
-- papéis de administrador.
--
-- 1. `e_admin()` passa a considerar ADMIN e SUDO, então todas as policies e
--    RPCs administrativas existentes são herdadas automaticamente pelo SUDO.
-- 2. `e_sudo()` identifica o superusuário.
-- 3. O usuário configurado no ambiente é promovido a SUDO.
-- 4. Trigger em `perfis`: somente SUDO pode promover/rebaixar entre EQUIPE e
--    ADMIN; ADMIN não altera papéis administrativos e ninguém cria/altera um
--    SUDO pela aplicação (só por SQL administrativo).
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Helpers de autorização
-- ---------------------------------------------------------------------------

create or replace function public.e_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel in ('ADMIN', 'SUDO')
  );
$$;

create or replace function public.e_sudo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and papel = 'SUDO'
  );
$$;

revoke all on function public.e_sudo() from public, anon;
grant execute on function public.e_sudo() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Promove o usuário configurado neste ambiente a SUDO
-- ---------------------------------------------------------------------------

update public.perfis
   set papel = 'SUDO'
 where lower(email) = 'jhon.augustosilva@gmail.com';

-- ---------------------------------------------------------------------------
-- 2. Proteção contra alteração indevida de papel
-- ---------------------------------------------------------------------------

create or replace function public.proteger_alteracao_papel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.papel is not distinct from old.papel then
    return new;
  end if;

  -- Operações administrativas diretas (service_role/postgres/SQL editor) não
  -- têm auth.uid() e continuam podendo conceder/rebaixar papéis.
  if auth.uid() is null then
    return new;
  end if;

  if old.papel = 'SUDO' or new.papel = 'SUDO' then
    raise exception 'APENAS_SUDO_PODE_ALTERAR_PAPEL: o papel SUDO só pode ser alterado por SQL administrativo.';
  end if;

  if not public.e_sudo() then
    raise exception 'APENAS_SUDO_PODE_ALTERAR_PAPEL: apenas o SUDO pode promover ou rebaixar administradores.';
  end if;

  return new;
end;
$$;

drop trigger if exists perfis_proteger_papel_trigger on public.perfis;
create trigger perfis_proteger_papel_trigger
  before update of papel on public.perfis
  for each row execute function public.proteger_alteracao_papel();

commit;
