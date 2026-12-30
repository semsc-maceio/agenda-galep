-- ---------------------------------------------------------------------------
-- Modelos de documentos no Supabase Storage
--
-- Os arquivos alvara.docx e declaracao.docx ficam no bucket privado
-- `modelos-documentos`. A leitura pelo app exige sessão autenticada, perfil
-- administrador e `pode_escrever()`; o perfil LEITURA continua sem acesso.
-- Upload/gestão dos modelos são feitos pelo painel/SQL administrativo
-- (service_role), sem policy de escrita para usuários comuns.
-- ---------------------------------------------------------------------------

begin;

insert into storage.buckets (id, name, public)
values ('modelos-documentos', 'modelos-documentos', false)
on conflict (id) do update set public = false;

drop policy if exists modelos_documentos_leitura_admin on storage.objects;

create policy modelos_documentos_leitura_admin on storage.objects
  for select to authenticated
  using (
    bucket_id = 'modelos-documentos'
    and public.pode_escrever()
    and public.e_admin()
  );

commit;
