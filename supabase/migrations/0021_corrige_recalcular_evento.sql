-- ---------------------------------------------------------------------------
-- Marco 19 — Correção do trigger recalcular_evento
--
-- A migração 0019 recriou `recalcular_evento` com chamadas a
-- `horario_inicio_minutos`/`horario_fim_minutos`, funções que não existem
-- neste banco. O resultado era um erro em QUALQUER INSERT/UPDATE em
-- `public.eventos`:
--   function public.horario_inicio_minutos(date, text, integer, jsonb)
--   does not exist
--
-- Esta migração restaura a implementação válida (0006), preservando o
-- comportamento de exceções de horário e vínculo automático de bairro, e
-- acrescenta apenas o suporte a `interdicao_via`.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.recalcular_evento() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  montagem_informada boolean;
  desmontagem_informada boolean;
  mont_data date; mont_min int;
  des_data date; des_min int;
  padrao_ini int; padrao_fim int;
  ocorrencia record;
  primeira record; ultima record;
  num_bloco int := 0;
  inicio_bloco timestamptz; fim_bloco timestamptz;
  local_chave_nova text;
  excecoes_json jsonb;
  horarios record;
begin
  -- Textos em caixa alta (o texto original de datas/horário é preservado,
  -- pois o formato é estruturado; campos livres são normalizados).
  new.nome_evento := public.normalizar_texto(new.nome_evento);
  new.responsavel := public.normalizar_texto(new.responsavel);
  new.endereco := public.normalizar_texto(new.endereco);
  new.bairro_texto := public.normalizar_texto(new.bairro_texto);
  new.observacoes := public.normalizar_texto(new.observacoes);
  new.montagem_texto := public.normalizar_texto(coalesce(new.montagem_texto, ''));
  new.desmontagem_texto := public.normalizar_texto(coalesce(new.desmontagem_texto, ''));

  -- Vincula o bairro pela chave ou apelido; sem correspondência fica null
  -- (BAIRRO DESCONHECIDO), preservando o texto original.
  select b.id into new.bairro_id from public.bairros b
  where b.chave = public.chave_comparacao(new.bairro_texto)
     or public.chave_comparacao(new.bairro_texto) = any (
       select public.chave_comparacao(a) from unnest(b.apelidos) a
     )
  limit 1;

  -- Datas e horário (validam e levantam exceção em caso de erro).
  padrao_ini := null; padrao_fim := null;
  excecoes_json := '[]'::jsonb;
  for horarios in select * from public.ler_horarios(new.horario_texto) loop
    if horarios.exc_data is not null then
      excecoes_json := excecoes_json || jsonb_build_object(
        'data', horarios.exc_data,
        'inicio_min', horarios.exc_inicio,
        'fim_min', horarios.exc_fim
      );
    end if;
    if horarios.padrao_inicio is not null and padrao_ini is null then
      padrao_ini := horarios.padrao_inicio;
      padrao_fim := horarios.padrao_fim;
    end if;
  end loop;
  new.horario_padrao_inicio_min := padrao_ini;
  new.horario_padrao_fim_min := padrao_fim;
  new.excecoes_horario := excecoes_json;

  -- Ocorrências: cada dia de cada bloco, com horário padrão ou exceção.
  delete from public.evento_ocorrencias where evento_id = new.id;
  for ocorrencia in
    select b.tipo, d.data,
      coalesce(e.ini, new.horario_padrao_inicio_min) as ini,
      coalesce(e.fim, new.horario_padrao_fim_min) as fim
    from public.expandir_datas(new.datas_texto) b
    cross join lateral generate_series(b.inicio, b.fim, interval '1 day') as d(data)
    left join lateral (
      select (exc->>'inicio_min')::int as ini, (exc->>'fim_min')::int as fim
      from jsonb_array_elements(new.excecoes_horario) exc
      where (exc->>'data')::date = d.data
    ) e on true
  loop
    if ocorrencia.ini is null or ocorrencia.fim is null then
      raise exception 'HORARIO_AUSENTE: sem horário para %', ocorrencia.data;
    end if;
    insert into public.evento_ocorrencias (evento_id, data, inicio, fim)
    values (
      new.id,
      ocorrencia.data,
      (ocorrencia.data::timestamp + make_interval(mins => ocorrencia.ini)) at time zone 'America/Maceio',
      (ocorrencia.data::timestamp + make_interval(mins => ocorrencia.fim)) at time zone 'America/Maceio'
    );
  end loop;

  select * into primeira from public.evento_ocorrencias
    where evento_id = new.id order by data limit 1;
  select * into ultima from public.evento_ocorrencias
    where evento_id = new.id order by data desc limit 1;
  if primeira is null then
    raise exception 'DATA_AUSENTE: informe ao menos uma data';
  end if;

  -- Montagem e desmontagem (seção 6.4).
  montagem_informada := new.montagem_texto <> '';
  if not montagem_informada then
    mont_data := primeira.data;
    mont_min := extract(hour from primeira.inicio at time zone 'America/Maceio') * 60
              + extract(minute from primeira.inicio at time zone 'America/Maceio');
  elsif new.montagem_texto ~ '^\d{1,2}:\d{2}$' then
    mont_min := public.ler_hora(new.montagem_texto);
    mont_data := case
      when mont_min <= (extract(hour from primeira.inicio at time zone 'America/Maceio') * 60
            + extract(minute from primeira.inicio at time zone 'America/Maceio'))
      then primeira.data
      else primeira.data - 1
    end;
  else
    mont_data := public.ler_data_brasil(split_part(new.montagem_texto, ' ', 1));
    mont_min := public.ler_hora(split_part(new.montagem_texto, ' ', 2));
    if mont_data is null or mont_min is null then
      raise exception 'MONTAGEM_INVALIDA: %', new.montagem_texto;
    end if;
    if (mont_data::timestamp + make_interval(mins => mont_min)) at time zone 'America/Maceio'
       > primeira.inicio then
      raise exception 'MONTAGEM_INVALIDA: posterior ao início da primeira ocorrência';
    end if;
  end if;

  desmontagem_informada := new.desmontagem_texto <> '';
  if not desmontagem_informada then
    -- Término real da última ocorrência; pode cair no dia seguinte quando o
    -- horário cruza a meia-noite.
    des_data := (ultima.fim at time zone 'America/Maceio')::date;
    des_min := extract(hour from ultima.fim at time zone 'America/Maceio') * 60
             + extract(minute from ultima.fim at time zone 'America/Maceio');
  elsif new.desmontagem_texto ~ '^\d{1,2}:\d{2}$' then
    des_min := public.ler_hora(new.desmontagem_texto);
    -- Âncora no dia real do término; hora menor que a do término cai no dia
    -- seguinte (ex.: término 23:30, desmontagem 02:00).
    des_data := (ultima.fim at time zone 'America/Maceio')::date;
    if (extract(hour from ultima.fim at time zone 'America/Maceio') * 60
        + extract(minute from ultima.fim at time zone 'America/Maceio')) > des_min then
      des_data := des_data + 1;
    end if;
  else
    des_data := public.ler_data_brasil(split_part(new.desmontagem_texto, ' ', 1));
    des_min := public.ler_hora(split_part(new.desmontagem_texto, ' ', 2));
    if des_data is null or des_min is null then
      raise exception 'DESMONTAGEM_INVALIDA: %', new.desmontagem_texto;
    end if;
    if (des_data::timestamp + make_interval(mins => des_min)) at time zone 'America/Maceio'
       < ultima.fim then
      raise exception 'DESMONTAGEM_INVALIDA: anterior ao término da última ocorrência';
    end if;
  end if;

  new.montagem_data := mont_data;
  new.montagem_minutos := mont_min;
  new.montagem_informada := montagem_informada;
  new.desmontagem_data := des_data;
  new.desmontagem_minutos := des_min;
  new.desmontagem_informada := desmontagem_informada;

  -- Intervalos de ocupação: um por bloco; montagem estende o primeiro,
  -- desmontagem estende o último (seção 6.6).
  delete from public.evento_ocupacoes where evento_id = new.id;
  for ocorrencia in select * from public.expandir_datas(new.datas_texto) order by inicio loop
    num_bloco := num_bloco + 1;
    select o.inicio into inicio_bloco from public.evento_ocorrencias o
      where o.evento_id = new.id and o.data = ocorrencia.inicio;
    select o.fim into fim_bloco from public.evento_ocorrencias o
      where o.evento_id = new.id and o.data = ocorrencia.fim;

    if num_bloco = 1 then
      inicio_bloco := least(
        inicio_bloco,
        (mont_data::timestamp + make_interval(mins => mont_min)) at time zone 'America/Maceio'
      );
    end if;
    if ocorrencia.fim = (select max(fim) from public.expandir_datas(new.datas_texto)) then
      fim_bloco := greatest(
        fim_bloco,
        (des_data::timestamp + make_interval(mins => des_min)) at time zone 'America/Maceio'
      );
    end if;

    insert into public.evento_ocupacoes (evento_id, num_bloco, periodo)
    values (new.id, num_bloco, tstzrange(inicio_bloco, fim_bloco, '[)'));
  end loop;

  -- Campos derivados.
  new.local_chave := public.chave_local(new.endereco);
  new.tipo_espaco_id := public.derivar_tipo_espaco(new.endereco);
  new.grande_porte := coalesce(new.publico_estimado, 0) >= 500;
  new.interdicao_via := coalesce(new.interdicao_via, false);

  -- Texto de busca (seção 8.3): todas as colunas exibidas, caixa alta, sem acentos.
  new.busca_texto := public.chave_comparacao(concat_ws(' ',
    new.numero_processo,
    to_char(new.solicitacao, 'DD/MM/YYYY'),
    new.nome_evento,
    new.responsavel,
    new.endereco,
    new.bairro_texto,
    new.datas_texto,
    new.horario_texto,
    case when new.montagem_texto <> '' then new.montagem_texto else null end,
    case when new.desmontagem_texto <> '' then new.desmontagem_texto else null end,
    (select n.nome from public.naturezas n where n.id = new.natureza_id),
    new.status::text,
    case when new.publico_estimado is not null then new.publico_estimado::text else null end,
    new.observacoes,
    case when new.interdicao_via then 'INTERDICAO_VIA' else null end
  ));

  -- Auditoria.
  if tg_op = 'INSERT' then
    new.criado_por := coalesce(auth.uid(), new.criado_por);
  end if;
  new.atualizado_por := auth.uid();
  new.atualizado_em := now();

  return new;
end;
$$;

-- O trigger é SECURITY DEFINER; não precisa (nem deve) ser exposto a anon.
revoke execute on function public.recalcular_evento() from anon, public;

commit;
