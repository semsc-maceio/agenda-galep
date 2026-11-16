-- ---------------------------------------------------------------------------
-- Correção: criação de evento pelo formulário (INSERT)
--
-- O trigger `recalcular_evento` roda BEFORE INSERT e grava as ocorrências e
-- ocupações derivadas antes de a linha do evento existir. Com as FKs em modo
-- imediato, o INSERT falhava com violação de chave estrangeira — a criação de
-- evento pelo formulário nunca funcionou contra o banco.
--
-- As FKs passam a ser adiadas (`deferrable initially deferred`): a checagem
-- acontece no commit da transação, quando a linha do evento já existe. Nada
-- muda para leitura, atualização ou exclusão em cascata; o estado final é o
-- mesmo e nunca fica órfão fora de uma transação.
-- ---------------------------------------------------------------------------

alter table public.evento_ocorrencias
  drop constraint evento_ocorrencias_evento_id_fkey,
  add constraint evento_ocorrencias_evento_id_fkey
    foreign key (evento_id) references public.eventos (id)
    on delete cascade
    deferrable initially deferred;

alter table public.evento_ocupacoes
  drop constraint evento_ocupacoes_evento_id_fkey,
  add constraint evento_ocupacoes_evento_id_fkey
    foreign key (evento_id) references public.eventos (id)
    on delete cascade
    deferrable initially deferred;
