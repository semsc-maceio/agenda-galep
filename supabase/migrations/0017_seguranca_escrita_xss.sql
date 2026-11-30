-- ---------------------------------------------------------------------------
-- Marco 17 — Segurança de gravação e prevenção de XSS
--
-- 1. Restringe INSERT em eventos: o campo criado_por deve ser o próprio
--    usuário autenticado. Não permite se passar por outro servidor.
-- 2. Adiciona função strip_html() e trigger para remover tags HTML e
--    entidades de campos de texto livre (prevenção de XSS armazenado).
-- ---------------------------------------------------------------------------

-- ===========================================================================
-- 1. Criado_por só pode ser o próprio usuário autenticado
-- ===========================================================================

drop policy if exists eventos_escrita on public.eventos;

create policy eventos_escrita on public.eventos
  for insert to authenticated
  with check (criado_por = auth.uid());

-- Comentário: o trigger recalcular_evento (BEFORE INSERT) já define
-- new.criado_por := coalesce(auth.uid(), new.criado_por). A policy acima
-- é defesa em profundidade: mesmo que o cliente envie um UUID de outra
-- pessoa no corpo da requisição, a gravação só é aceita se, após os
-- triggers, criado_por for igual a auth.uid().

-- ===========================================================================
-- 2. Função para remover tags HTML e entidades (prevenção XSS)
-- ===========================================================================

create or replace function public.strip_html(t text) returns text
language sql immutable
set search_path = public
as $$
  select regexp_replace(
           regexp_replace(coalesce(t, ''), '<[^>]*>', '', 'g'),
           '&[a-zA-Z0-9#]+;', '', 'g'
         );
$$;

-- ===========================================================================
-- 3. Trigger que sanitiza campos de texto livre antes de gravar
-- ===========================================================================

create or replace function public.sanitizar_texto_evento() returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  new.nome_evento        := public.strip_html(new.nome_evento);
  new.responsavel        := public.strip_html(new.responsavel);
  new.endereco           := public.strip_html(new.endereco);
  new.bairro_texto       := public.strip_html(new.bairro_texto);
  new.montagem_texto     := public.strip_html(new.montagem_texto);
  new.desmontagem_texto  := public.strip_html(new.desmontagem_texto);
  new.datas_texto        := public.strip_html(new.datas_texto);
  new.horario_texto      := public.strip_html(new.horario_texto);
  new.observacoes        := public.strip_html(new.observacoes);
  return new;
end;
$$;

create trigger sanitizar_evento_trigger
  before insert or update of
    nome_evento, responsavel, endereco, bairro_texto,
    montagem_texto, desmontagem_texto, datas_texto, horario_texto, observacoes
  on public.eventos
  for each row execute function public.sanitizar_texto_evento();
