-- ---------------------------------------------------------------------------
-- 0040 — Corrige a RPC listar_usuarios_admin()
--
-- A função declara `identificador_doc text` no RETURNS TABLE, mas a coluna
-- `perfis.identificador_doc` é `varchar(5)` (migração 0031). O PostgreSQL exige
-- correspondência exata no RETURN QUERY, gerando:
--   structure of query does not match function result type
--   (character varying(5) não corresponde a text)
--
-- Correção: converter a coluna para text na projeção, mantendo a assinatura
-- pública, o mascaramento de SUDO e as permissões da 0035.
-- ---------------------------------------------------------------------------

begin;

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
         p.identificador_doc::text,
         p.criado_em
  from public.perfis p
  order by p.email;
end;
$$;

revoke all on function public.listar_usuarios_admin() from public, anon;
grant execute on function public.listar_usuarios_admin() to authenticated;

commit;
