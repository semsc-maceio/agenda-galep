-- ---------------------------------------------------------------------------
-- Ajustes de segurança do bucket real dos modelos de documentos.
--
-- O bucket usado no projeto é `confeccao_docs` (arquivos alvara.docx e
-- declaracao.docx na raiz). A 0036 criou a policy no nome provisório
-- `modelos-documentos`, que ficou vazio; esta migração move a policy para o
-- bucket real, limita tamanho/MIME e fecha EXECUTE de `e_admin()` para
-- anon/PUBLIC. O bucket vazio `modelos-documentos` deve ser removido pelo
-- painel do Storage (o Supabase bloqueia DELETE direto em storage.buckets).
-- ---------------------------------------------------------------------------

begin;

drop policy if exists modelos_documentos_leitura_admin on storage.objects;
drop policy if exists confeccao_docs_leitura_admin on storage.objects;

create policy confeccao_docs_leitura_admin on storage.objects
  for select to authenticated
  using (
    bucket_id = 'confeccao_docs'
    and public.pode_escrever()
    and public.e_admin()
  );

update storage.buckets
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array[
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
where id = 'confeccao_docs';

revoke all on function public.e_admin() from public, anon;
grant execute on function public.e_admin() to authenticated;

commit;
