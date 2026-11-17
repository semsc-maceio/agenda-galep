-- Marco 7 (E2E): remove o usuário de teste criado por qa-e2e-criar.sql.
-- npx supabase db query --remote --yes -f scripts/qa-e2e-remover.sql
-- A exclusão em cascade em auth.users remove também as identidades;
-- a linha em perfis cai por FK com ON DELETE CASCADE.

delete from auth.users where email = 'qa-e2e@example.com';

select
  (select count(*) from auth.users where email = 'qa-e2e@example.com') as usuario_restante,
  (select count(*) from public.perfis p join auth.users u on u.id = p.id where u.email = 'qa-e2e@example.com') as perfil_restante;
