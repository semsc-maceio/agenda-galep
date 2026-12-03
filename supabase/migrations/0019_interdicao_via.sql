-- ---------------------------------------------------------------------------
-- Marco 19 — Interdição de Via
--
-- Adiciona a coluna `interdicao_via` aos eventos, índice parcial para
-- consultas ativas, atualiza o trigger de recálculo, a importação em lote e
-- a RPC do dashboard com filtro "Apenas interdição de via" e lista de
-- locais interditados para o mapa.
-- ---------------------------------------------------------------------------

begin;

-- 1. Coluna no eventos
alter table public.eventos
  add column if not exists interdicao_via boolean not null default false;

-- 2. Índice parcial para bairros com interdição ativa
create index if not exists idx_eventos_interdicao_ativa
  on public.eventos (bairro_id)
  where excluido_em is null and interdicao_via = true;

-- 3. Trigger recalcular_evento (recriação completa)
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

-- 4. Importação em lote (recriação com interdicao_via)
create or replace function public.importar_lote_eventos(p_linhas jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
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
        desmontagem_texto, natureza_id, publico_estimado, status, observacoes,
        interdicao_via
      )
      select
        r.numero_processo, r.solicitacao, r.nome_evento, r.responsavel, r.endereco,
        r.bairro_texto, r.bairro_id, coalesce(r.montagem_texto, ''), r.datas_texto,
        r.horario_texto, coalesce(r.desmontagem_texto, ''), r.natureza_id,
        r.publico_estimado, r.status, coalesce(r.observacoes, ''),
        coalesce(r.interdicao_via, false)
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

-- A importação é exclusiva de administradores e só é chamada pelo cliente
-- autenticado; não deve ficar exposta a anon/PUBLIC.
revoke all on function public.importar_lote_eventos(jsonb) from public, anon;
grant execute on function public.importar_lote_eventos(jsonb) to authenticated;

-- 5. RPC dashboard_agregados (nova assinatura com p_apenas_interdicao)
-- Remover assinatura antiga (5 parâmetros) para não deixar overload exposto
drop function if exists public.dashboard_agregados(int, int, text[], public.status_evento, uuid);

create or replace function public.dashboard_agregados(
  p_ano int default null,
  p_mes int default null,
  p_bairros text[] default null,
  p_status public.status_evento default null,
  p_natureza uuid default null,
  p_apenas_interdicao boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_hoje date := (now() at time zone 'America/Maceio')::date;
  periodo_inicio date;
  periodo_fim date; -- inclusivo
begin
  if p_mes is not null and (p_mes < 1 or p_mes > 12) then
    raise exception 'MÊS_INVÁLIDO: %', p_mes using errcode = '22023';
  end if;
  if p_ano is not null and (p_ano < 1900 or p_ano > 2200) then
    raise exception 'ANO_INVÁLIDO: %', p_ano using errcode = '22023';
  end if;

  -- Período do seletor (inclusivo nas duas pontas).
  if p_ano is not null and p_mes is not null then
    periodo_inicio := make_date(p_ano, p_mes, 1);
    periodo_fim := (periodo_inicio + interval '1 month - 1 day')::date;
  elsif p_ano is not null then
    periodo_inicio := make_date(p_ano, 1, 1);
    periodo_fim := make_date(p_ano, 12, 31);
  else
    periodo_inicio := '0001-01-01'::date;
    periodo_fim := '9999-12-31'::date;
  end if;

  return (
    with params as (
      select
        p_ano, p_mes, p_bairros, p_status, p_natureza, p_apenas_interdicao,
        periodo_inicio, periodo_fim,
        (p_bairros is not null) as filtro_bairro,
        (p_bairros is not null and cardinality(p_bairros) > 0) as tem_bairros_selecionados
    ),
    -- Universo dos filtros (sem período): base dos cartões e dos KPIs.
    base as (
      select
        e.id,
        e.status,
        e.publico_estimado,
        e.grande_porte,
        e.primeira_data,
        e.solicitacao,
        e.local_chave,
        e.bairro_id,
        e.tipo_espaco_id,
        e.bairro_texto,
        e.interdicao_via
      from public.eventos e
      cross join params p
      where e.excluido_em is null
        and (p.p_status is null or e.status = p.p_status)
        and (p.p_natureza is null or e.natureza_id = p.p_natureza)
        and (not p.p_apenas_interdicao or e.interdicao_via)
        and (
          not p.filtro_bairro
          or (p.tem_bairros_selecionados
              and e.bairro_id in (
                select b.id from public.bairros b where b.chave = any (p.p_bairros)
              ))
          or ((not p.tem_bairros_selecionados) and e.bairro_id is null)
        )
    ),
    -- Eventos com alguma ocorrência dentro do período selecionado.
    eventos_filtrados as (
      select b.*
      from base b
      cross join params p
      where exists (
        select 1
        from public.evento_ocorrencias o
        where o.evento_id = b.id
          and o.data between p.periodo_inicio and p.periodo_fim
      )
    ),
    -- Locais interditados no período/filtros atuais (para o mapa).
    locais_interditados as (
      select distinct ef.local_chave
      from eventos_filtrados ef
      where ef.interdicao_via
        and ef.local_chave is not null
        and ef.local_chave <> ''
    ),
    -- 1. KPIs executivos.
    kpis as (
      select
        count(*)::int as total_eventos,
        coalesce(sum(publico_estimado), 0)::bigint as publico_total,
        coalesce(sum(case when status = 'AUTORIZADO' then publico_estimado else 0 end), 0)::bigint as publico_autorizado,
        count(*) filter (where grande_porte)::int as grande_porte,
        count(*) filter (where status in ('INDEFERIDO', 'IRREGULAR'))::int as indeferido_irregular,
        count(*) filter (
          where status = 'PENDENTE'
            and primeira_data between v_hoje and v_hoje + 7
        )::int as pendentes_urgentes_7dias,
        round(avg(
          case when solicitacao is not null and primeira_data is not null
            then (primeira_data - solicitacao)
          end
        )::numeric, 1) as antecedencia_media_dias
      from eventos_filtrados
    ),
    -- 2. Distribuição por tipo de espaço.
    por_tipo_espaco as (
      select
        coalesce(te.nome, 'Não classificado') as nome,
        count(*)::int as total,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total
      from eventos_filtrados ef
      left join public.tipos_espaco te on te.id = ef.tipo_espaco_id
      group by te.id, te.nome
      order by total desc, nome
    ),
    -- 3. Top 5 locais mais demandados.
    top_locais as (
      select
        ef.local_chave,
        max(b.nome) as bairro_nome,
        count(*)::int as total,
        count(*) filter (where ef.status = 'PENDENTE')::int as pendentes,
        count(*) filter (where ef.status = 'AUTORIZADO')::int as autorizados,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total
      from eventos_filtrados ef
      left join public.bairros b on b.id = ef.bairro_id
      where ef.local_chave is not null and ef.local_chave <> ''
      group by ef.local_chave
      order by total desc, ef.local_chave
      limit 5
    ),
    -- 4. Mapa por bairro (enriquecido com contador de interdições).
    mapa_bairros as (
      select
        b.chave,
        b.nome,
        count(distinct ef.id)::int as total,
        coalesce(sum(ef.publico_estimado), 0)::bigint as publico_total,
        count(*) filter (where ef.grande_porte)::int as grande_porte,
        count(*) filter (where ef.status = 'PENDENTE')::int as pendentes,
        count(*) filter (where ef.status = 'AUTORIZADO')::int as autorizados,
        count(*) filter (where ef.interdicao_via)::int as interdicoes,
        (
          select ef2.local_chave
          from eventos_filtrados ef2
          where ef2.bairro_id = b.id
            and ef2.local_chave is not null
            and ef2.local_chave <> ''
          group by ef2.local_chave
          order by count(*) desc, ef2.local_chave
          limit 1
        ) as top_local
      from public.bairros b
      left join eventos_filtrados ef on ef.bairro_id = b.id
      where b.poligono_vinculado
      group by b.id, b.chave, b.nome
      order by total desc, b.chave
    ),
    sem_bairro as (
      select count(distinct id)::int as total
      from eventos_filtrados
      where bairro_id is null
    ),
    -- Cartões independentes do seletor de período.
    proximos7 as (
      select b.status, count(distinct b.id)::int as total
      from base b
      join public.evento_ocorrencias o on o.evento_id = b.id
      where o.data >= v_hoje and o.data < v_hoje + 7
      group by b.status
    ),
    no_mes as (
      select b.status, count(distinct b.id)::int as total
      from base b
      join public.evento_ocorrencias o on o.evento_id = b.id
      where o.data >= date_trunc('month', v_hoje)::date
        and o.data < (date_trunc('month', v_hoje) + interval '1 month')::date
      group by b.status
    ),
    ordem_status(status, ord) as (
      values
        ('PENDENTE'::public.status_evento, 1),
        ('AUTORIZADO'::public.status_evento, 2),
        ('INDEFERIDO'::public.status_evento, 3),
        ('DESISTENTE'::public.status_evento, 4),
        ('IRREGULAR'::public.status_evento, 5)
    ),
    cartao_7dias as (
      select
        coalesce(sum(p.total), 0)::int as total,
        jsonb_agg(
          jsonb_build_object('status', o.status::text, 'total', coalesce(p.total, 0))
          order by o.ord
        ) as por_status
      from ordem_status o
      left join proximos7 p on p.status = o.status
    ),
    cartao_mes as (
      select
        coalesce(sum(p.total), 0)::int as total,
        jsonb_agg(
          jsonb_build_object('status', o.status::text, 'total', coalesce(p.total, 0))
          order by o.ord
        ) as por_status
      from ordem_status o
      left join no_mes p on p.status = o.status
    ),
    catalogo_sem as (
      select coalesce(jsonb_agg(b.nome order by b.nome), '[]'::jsonb) as lista
      from public.bairros b
      where not b.poligono_vinculado
    )
    select jsonb_build_object(
      'geradoEm', to_char(now() at time zone 'America/Maceio', 'YYYY-MM-DD HH24:MI'),
      'hoje', v_hoje,
      'proximos7Dias', jsonb_build_object(
        'inicio', v_hoje,
        'fim', v_hoje + 6,
        'total', (select total from cartao_7dias),
        'porStatus', (select por_status from cartao_7dias)
      ),
      'noMes', jsonb_build_object(
        'ano', extract(year from v_hoje)::int,
        'mes', extract(month from v_hoje)::int,
        'total', (select total from cartao_mes),
        'porStatus', (select por_status from cartao_mes)
      ),
      'kpis', (
        select jsonb_build_object(
          'totalEventos', total_eventos,
          'publicoTotal', publico_total,
          'publicoAutorizado', publico_autorizado,
          'grandePorte', grande_porte,
          'indeferidoIrregular', indeferido_irregular,
          'pendentesUrgentes7Dias', pendentes_urgentes_7dias,
          'antecedenciaMediaDias', antecedencia_media_dias
        )
        from kpis
      ),
      'tiposEspaco', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'nome', nome,
            'total', total,
            'publicoTotal', publico_total
          )
        )
        from por_tipo_espaco
      ), '[]'::jsonb),
      'topLocais', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'localChave', local_chave,
            'bairroNome', bairro_nome,
            'total', total,
            'pendentes', pendentes,
            'autorizados', autorizados,
            'publicoTotal', publico_total
          )
        )
        from top_locais
      ), '[]'::jsonb),
      'mapa', jsonb_build_object(
        'porBairro', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'chave', chave,
              'nome', nome,
              'total', total,
              'publicoTotal', publico_total,
              'grandePorte', grande_porte,
              'pendentes', pendentes,
              'autorizados', autorizados,
              'interdicoes', interdicoes,
              'topLocal', top_local
            )
            order by total desc, chave
          )
          from mapa_bairros
        ), '[]'::jsonb),
        'semBairro', (select total from sem_bairro),
        'locaisInterditados', coalesce((
          select jsonb_agg(local_chave order by local_chave)
          from locais_interditados
        ), '[]'::jsonb)
      ),
      'catalogoSemPoligono', (select lista from catalogo_sem),
      'filtro', jsonb_build_object(
        'ano', p_ano,
        'mes', p_mes,
        'bairros', p_bairros,
        'status', p_status,
        'natureza', p_natureza,
        'apenasInterdicao', p_apenas_interdicao
      )
    )
  );
end;
$$;

-- 6. Segurança da RPC
revoke all on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean) from public, anon;
grant execute on function public.dashboard_agregados(int, int, text[], public.status_evento, uuid, boolean) to authenticated;

commit;