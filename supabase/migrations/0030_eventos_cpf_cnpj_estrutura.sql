-- ---------------------------------------------------------------------------
-- CPF/CNPJ e estrutura do evento
--
-- Novos campos obrigatórios no cadastro de processos pela agenda, usados para
-- preencher automaticamente a declaração e o alvará. As colunas nascem com
-- default vazio para preservar os processos antigos, que não são migrados nem
-- preenchidos retroativamente.
-- ---------------------------------------------------------------------------

begin;

alter table public.eventos
  add column if not exists cpf_cnpj text not null default '',
  add column if not exists estrutura text not null default '';

comment on column public.eventos.cpf_cnpj is
  'CPF ou CNPJ do responsável, informado no cadastro do evento.';
comment on column public.eventos.estrutura is
  'Estrutura/espaço utilizado no evento, informado no cadastro.';

commit;
