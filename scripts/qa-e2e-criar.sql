-- Marco 7 (E2E): cria um usuário de teste para a suíte autenticada.
-- Uso:
--   1) Edite a senha abaixo ANTES de executar (mínimo 10 caracteres):
--        replace('qa-e2e@example.com', ...) — troque DEFINIR_UMA_SENHA_FORTE
--      ou: sed "s/DEFINIR_UMA_SENHA_FORTE/SuaSenhaAqui/" scripts/qa-e2e-criar.sql > /tmp/qa-criar.sql
--      e execute: npx supabase db query --remote --yes -f /tmp/qa-criar.sql
--   2) exporte E2E_EMAIL=qa-e2e@example.com E2E_PASSWORD=<senha>
--   3) npx playwright test
--   4) REMOVA o usuário com:
--        npx supabase db query --remote --yes -f scripts/qa-e2e-remover.sql
-- O usuário é exclusivo para testes e não deve permanecer no projeto remoto.
-- O trigger `ao_cadastrar_usuario` cria automaticamente a linha em perfis.

do $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, is_sso_user,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change_token, phone_change
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
    'qa-e2e@example.com', crypt('DEFINIR_UMA_SENHA_FORTE', gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, false, false,
    '', '', '', '', '', '', '', ''
  );
  insert into auth.identities (
    provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) values (
    uid::text, uid,
    jsonb_build_object('sub', uid::text, 'email', 'qa-e2e@example.com', 'email_verified', true),
    'email', now(), now(), now()
  );
end $$;

select
  (select count(*) from auth.users where email = 'qa-e2e@example.com') as usuario_criado,
  (select count(*) from public.perfis p join auth.users u on u.id = p.id where u.email = 'qa-e2e@example.com') as perfil_criado;
