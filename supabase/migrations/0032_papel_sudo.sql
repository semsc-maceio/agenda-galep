-- ---------------------------------------------------------------------------
-- Novo papel SUDO.
--
-- Fica em migração separada porque o PostgreSQL não permite usar um valor
-- recém-adicionado ao enum na mesma transação em que ele é criado. As
-- permissões e a restrição de promoção a ADMIN ficam na migração 0033.
-- ---------------------------------------------------------------------------

alter type public.papel_usuario add value if not exists 'SUDO';
