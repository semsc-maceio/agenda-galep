-- ---------------------------------------------------------------------------
-- Identificador personalizado de documentos por administrador
--
-- Iniciais curtas (até 5 caracteres) usadas no título dos documentos emitidos
-- pelo administrador, por exemplo "ALVARÁ JH 123/2026" e
-- "DECLARAÇÃO JH 133511". Perfis existentes nascem com vazio até o
-- administrador configurar o identificador na aba Usuários.
-- ---------------------------------------------------------------------------

begin;

alter table public.perfis
  add column if not exists identificador_doc varchar(5) not null default '';

alter table public.perfis
  drop constraint if exists perfis_identificador_doc_formato;

alter table public.perfis
  add constraint perfis_identificador_doc_formato
  check (identificador_doc = '' or identificador_doc ~ '^[A-Z0-9]{1,5}$');

comment on column public.perfis.identificador_doc is
  'Iniciais personalizadas do administrador usadas para identificar os documentos emitidos.';

commit;
