-- Marco 7 (segurança): revoga EXECUTE do papel anon/PUBLIC nas RPCs internas.
-- Contexto: o Supabase concede EXECUTE às novas funções no schema public para
-- anon/authenticated/service_role por padrão; o `revoke ... from public` da
-- migração 0009 não remove a concessão explícita do papel anon, deixando as
-- RPCs públicas para qualquer detentor da chave publishable. A intenção da
-- 0009 era restringir o uso a authenticated; aqui a restrição é completada.
-- `e_admin()` permanece acessível: ela participa de expressões de policy.
-- Triggers (recalcular_evento, atualizar_primeira_data, etc.) continuam
-- funcionando: execução de trigger não depende do EXECUTE do papel.

revoke execute on function public.atualizar_primeira_data() from anon, public;
revoke execute on function public.conflitos_previstos(text, text[], uuid) from anon, public;
revoke execute on function public.criar_perfil_ao_cadastrar() from anon, public;
revoke execute on function public.dashboard_agregados(integer, integer, text[], public.status_evento, uuid) from anon, public;
revoke execute on function public.detectar_conflitos(integer, integer) from anon, public;
revoke execute on function public.importar_lote_eventos(jsonb) from anon, public;
revoke execute on function public.mudar_status_evento(uuid, public.status_evento, text) from anon, public;
revoke execute on function public.recalcular_evento() from anon, public;
revoke execute on function public.registrar_historico_status() from anon, public;
do $$
begin
  if exists (
    select 1 from pg_proc pr
    join pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'public' and pr.proname = 'rls_auto_enable'
      and pg_get_function_identity_arguments(pr.oid) = ''
  ) then
    revoke execute on function public.rls_auto_enable() from anon, public;
  end if;
end $$;
revoke execute on function public.verificar_autorizacao_conflitante() from anon, public;
