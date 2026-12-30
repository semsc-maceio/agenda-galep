-- ---------------------------------------------------------------------------
-- Exclusão lógica de eventos via RPC administrativa.
--
-- A policy `eventos_leitura` só permite SELECT de linhas com `excluido_em is
-- null`. Como o PostgreSQL também valida a policy de SELECT no novo registro
-- de um UPDATE, o UPDATE direto que grava `excluido_em` falha com
-- "new row violates row-level security policy". A exclusão lógica passa a ser
-- feita por esta função SECURITY DEFINER, restrita a ADMIN/SUDO, preservando o
-- registro no banco para auditoria sem expor eventos excluídos nas leituras.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.excluir_evento(p_evento uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := auth.uid();
  v_evento uuid;
begin
  if v_usuario is null then
    raise exception 'SESSAO_AUSENTE: faça login para excluir eventos';
  end if;

  if not public.pode_escrever() then
    raise exception 'PERFIL_SOMENTE_LEITURA: perfil de leitura não pode excluir eventos';
  end if;

  if not public.e_admin() then
    raise exception 'APENAS_ADMIN_PODE_EXCLUIR: somente administradores podem excluir eventos';
  end if;

  update public.eventos
     set excluido_em = now(),
         excluido_por = v_usuario
   where id = p_evento
     and excluido_em is null
  returning id into v_evento;

  if v_evento is null then
    raise exception 'EVENTO_INEXISTENTE: o evento não existe ou já foi excluído';
  end if;

  return v_evento;
end;
$$;

revoke all on function public.excluir_evento(uuid) from public, anon;
grant execute on function public.excluir_evento(uuid) to authenticated;

commit;
