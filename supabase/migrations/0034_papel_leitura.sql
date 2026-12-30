-- ---------------------------------------------------------------------------
-- Novo papel LEITURA (somente consulta).
--
-- Fica em migração separada porque o PostgreSQL não permite usar um valor
-- recém-adicionado ao enum na mesma transação em que ele é criado. As
-- permissões e o bloqueio de escrita ficam na migração 0035.
-- ---------------------------------------------------------------------------

alter type public.papel_usuario add value if not exists 'LEITURA';
