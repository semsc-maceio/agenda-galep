-- ---------------------------------------------------------------------------
-- Marco 14 — Blindagem do banco real (auditoria de segurança)
--
-- 1. Fecha escrita direta (INSERT/UPDATE/DELETE) via PostGREST nas tabelas
--    derivadas evento_ocorrencias e evento_ocupacoes. Elas são populadas
--    exclusivamente pelo trigger recalcular_evento (SECURITY DEFINER); a
--    interface nunca deve gravar nelas diretamente.
-- ---------------------------------------------------------------------------

drop policy if exists evento_ocorrencias_escrita on public.evento_ocorrencias;
drop policy if exists evento_ocupacoes_escrita on public.evento_ocupacoes;

-- ---------------------------------------------------------------------------
-- 2. Importação CSV não deve pular o bloqueio de impedimento.
--
-- verificar_impedimento() ignorava bloqueios quando app.pular_bloqueio_autorizacao
-- ou app.pular_bloqueio_impedimento estavam ligados. A flag de autorização segue
-- valida (importação histórica pode trazer conflitos pré-existentes), mas a
-- flag de impedimento é removida: locais com impedimento ativo continuam
-- bloqueados mesmo na importação.
-- ---------------------------------------------------------------------------

create or replace function public.verificar_impedimento() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bloqueio record;
  mudou_para_autorizado boolean;
begin
  if new.excluido_em is not null then
    return null;
  end if;

  -- Importação CSV continua pulando apenas o bloqueio de autorização (conflitos
  -- pré-existentes na base importada). Impedimentos ativos nunca são pulados.
  if current_setting('app.pular_bloqueio_autorizacao', true) = 'on' then
    return null;
  end if;

  mudou_para_autorizado := new.status = 'AUTORIZADO'
    and (tg_op = 'INSERT' or old.status is distinct from 'AUTORIZADO');

  if tg_op = 'UPDATE'
    and not mudou_para_autorizado
    and old.local_chave = new.local_chave
    and old.datas_texto = new.datas_texto
    and old.horario_texto = new.horario_texto
    and old.montagem_texto = new.montagem_texto
    and old.desmontagem_texto = new.desmontagem_texto
    and old.excluido_em is not distinct from new.excluido_em
  then
    return null;
  end if;

  select i.motivo, i.inicio, i.fim
    into bloqueio
  from public.evento_ocupacoes o
  join public.impedimentos i
    on i.ativo
   and i.local_chave = new.local_chave
   and tstzrange(i.inicio, i.fim, '[)') && o.periodo
  where o.evento_id = new.id
  order by i.inicio
  limit 1;

  if bloqueio is not null then
    raise exception 'IMPEDIMENTO|%|%|%',
      bloqueio.motivo,
      to_char(bloqueio.inicio at time zone 'America/Maceio', 'DD/MM/YYYY HH24:MI'),
      to_char(bloqueio.fim at time zone 'America/Maceio', 'DD/MM/YYYY HH24:MI');
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Sanitiza sqlerrm em importar_lote_eventos: erros brutos (ex.:
--    IMPEDIMENTO|..., nomes de constraint, formatos internos) não vazam para
--    o cliente. Mensagens conhecidas são traduzidas; o restante vira texto
--    administrativo genérico.
-- ---------------------------------------------------------------------------

create or replace function public.importar_lote_eventos(p_linhas jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  resultado jsonb := '[]'::jsonb;
  indice int;
  linha jsonb;
  mensagem_segura text;
begin
  if not public.e_admin() then
    raise exception 'IMPORTACAO_SEM_PERMISSAO: apenas administradores importam eventos';
  end if;

  perform set_config('app.pular_bloqueio_autorizacao', 'on', true);

  for indice in 0 .. coalesce(jsonb_array_length(p_linhas), 0) - 1
  loop
    linha := p_linhas -> indice;
    begin
      insert into public.eventos (
        numero_processo, solicitacao, nome_evento, responsavel, endereco,
        bairro_texto, bairro_id, montagem_texto, datas_texto, horario_texto,
        desmontagem_texto, natureza_id, publico_estimado, status, observacoes
      )
      select
        r.numero_processo, r.solicitacao, r.nome_evento, r.responsavel, r.endereco,
        r.bairro_texto, r.bairro_id, coalesce(r.montagem_texto, ''), r.datas_texto,
        r.horario_texto, coalesce(r.desmontagem_texto, ''), r.natureza_id,
        r.publico_estimado, r.status, coalesce(r.observacoes, '')
      from jsonb_populate_record(null::public.eventos, linha) r;
    exception when others then
      mensagem_segura :=
        case
          when sqlerrm like 'IMPEDIMENTO|%' then
            'Este local está impedido no período informado.'
          when sqlerrm like 'AUTORIZACAO_BLOQUEADA|%' then
            'Não é possível autorizar: este local já tem um evento autorizado no mesmo período.'
          when sqlerrm like '%unique_violation%' then
            'Já existe um evento cadastrado com este número de processo.'
          when sqlerrm like '%foreign_key_violation%' then
            'Referência inválida: verifique natureza, bairro e tipo de espaço.'
          else
            'Não foi possível importar esta linha. Verifique os dados e tente novamente.'
        end;
      resultado := resultado || jsonb_build_object(
        'indice', indice,
        'erro', mensagem_segura
      );
    end;
  end loop;

  return resultado;
end;
$$;

commit;