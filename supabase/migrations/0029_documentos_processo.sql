-- ---------------------------------------------------------------------------
-- Documentos do processo (alvará e declaração)
--
-- 1. Dados pessoais do perfil: nome completo e CPF usados na assinatura da
--    declaração pelo usuário logado. O CPF é guardado só com dígitos.
--    - ADMIN continua gerenciando qualquer perfil pela policy existente
--      (`perfis_admin_gerencia`);
--    - o próprio usuário atualiza apenas nome/CPF pela RPC
--      `atualizar_meu_perfil` (não abre UPDATE direto para não permitir
--      alterar o próprio papel).
-- 2. Diretores/cargos do alvará: quatro blocos de assinatura configuráveis no
--    painel administrativo e legíveis por qualquer usuário autenticado (a
--    exportação acontece no detalhe do evento).
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Nome completo e CPF no perfil
-- ---------------------------------------------------------------------------

alter table public.perfis
  add column if not exists nome_completo text not null default '',
  add column if not exists cpf text not null default '';

alter table public.perfis
  drop constraint if exists perfis_cpf_valido;

alter table public.perfis
  add constraint perfis_cpf_valido check (cpf = '' or cpf ~ '^[0-9]{11}$');

create or replace function public.atualizar_meu_perfil(
  p_nome_completo text,
  p_cpf text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text;
  v_cpf text;
begin
  if auth.uid() is null then
    raise exception 'É necessário estar autenticado para atualizar o perfil.';
  end if;

  v_nome := regexp_replace(btrim(coalesce(p_nome_completo, '')), '\s{2,}', ' ', 'g');
  v_cpf := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');

  if v_nome = '' then
    raise exception 'Informe seu nome completo.';
  end if;

  if length(v_cpf) <> 11 then
    raise exception 'Informe um CPF com 11 dígitos.';
  end if;

  update public.perfis
     set nome_completo = v_nome,
         cpf = v_cpf
   where id = auth.uid();

  if not found then
    raise exception 'Perfil do usuário não encontrado.';
  end if;
end;
$$;

revoke all on function public.atualizar_meu_perfil(text, text) from public, anon;
grant execute on function public.atualizar_meu_perfil(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Diretores do alvará (4 blocos de assinatura)
-- ---------------------------------------------------------------------------

create table if not exists public.diretores_alvara (
  ordem smallint primary key check (ordem between 1 and 4),
  nome text not null default '',
  cargo text not null default '',
  matricula text not null default ''
);

insert into public.diretores_alvara (ordem, nome, cargo, matricula) values
  (1, 'MARIANA CALDAS TORRES',
      'Gerente da Gerência Técnica e Análise e Licenciamento de Evento, Publicidade e Utilização Sonora',
      '983004-9'),
  (2, 'DAYSE RAYANNE LORENTINO RAMOS',
      'Diretor de Licenciamento e Fiscalização de Posturas',
      '990159-0'),
  (3, 'ANA KARLA FERREIRA SOARES TENÓRIO',
      'Coordenador da Coordenação Geral de Controle de Atividades no Espaço público e de Processos Especiais',
      '982995-4'),
  (4, 'MARCOS ANDRÉ DA SILVA',
      'Subsecretário de Convívio Social da Secretaria Municipal de Segurança Cidadã',
      '982968-7')
on conflict (ordem) do nothing;

revoke all on public.diretores_alvara from anon, authenticated;
grant select, insert, update, delete on public.diretores_alvara to authenticated;

alter table public.diretores_alvara enable row level security;

drop policy if exists diretores_alvara_leitura on public.diretores_alvara;
create policy diretores_alvara_leitura on public.diretores_alvara
  for select to authenticated using (true);

drop policy if exists diretores_alvara_admin on public.diretores_alvara;
create policy diretores_alvara_admin on public.diretores_alvara
  for all to authenticated using (public.e_admin()) with check (public.e_admin());

commit;
