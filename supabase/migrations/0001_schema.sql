-- ============================================================================
-- Agenda de Eventos SEMSC — Migração 0001: esquema da fundação
-- Marcos 1: autenticação, catálogos, normalização (6.5), campos derivados
-- (6.3), datas/horário (6.4, 6.6, 6.7), ocorrências e intervalos de ocupação.
-- O banco é a fonte da verdade: os campos derivados são recalculados por
-- triggers e nunca digitados pelo usuário.
-- ============================================================================

create extension if not exists unaccent;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Enumerações
-- ---------------------------------------------------------------------------

create type status_evento as enum ('PENDENTE', 'AUTORIZADO', 'INDEFERIDO', 'DESISTENTE', 'IRREGULAR');
create type situacao_catalogo as enum ('ATIVA', 'INATIVA');
create type papel_usuario as enum ('EQUIPE', 'ADMIN');

-- ---------------------------------------------------------------------------
-- Normalização de texto (seção 6.5)
-- ---------------------------------------------------------------------------

-- Caixa alta, sem espaços das pontas e sem espaços internos repetidos.
create function public.normalizar_texto(t text) returns text
language sql immutable as $$
  select regexp_replace(btrim(upper(t)), '\s{2,}', ' ', 'g');
$$;

-- Chave de comparação: caixa alta, sem acentos, espaços normalizados.
create function public.chave_comparacao(t text) returns text
language sql stable as $$
  select public.normalizar_texto(unaccent(t));
$$;

-- ---------------------------------------------------------------------------
-- Perfis (papel de cada conta; contas são criadas pelo administrador)
-- ---------------------------------------------------------------------------

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  papel papel_usuario not null default 'EQUIPE',
  criado_em timestamptz not null default now()
);

create function public.e_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfis where id = auth.uid() and papel = 'ADMIN'
  );
$$;

create function public.criar_perfil_ao_cadastrar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger ao_cadastrar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil_ao_cadastrar();

-- ---------------------------------------------------------------------------
-- Catálogos (seção 6.2)
-- ---------------------------------------------------------------------------

create table public.bairros (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  chave text not null unique,           -- nome em caixa alta, sem acentos
  apelidos text[] not null default '{}', -- grafias alternativas
  poligono_vinculado boolean not null default false,
  criado_em timestamptz not null default now()
);

create table public.naturezas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  chave text not null unique,
  situacao situacao_catalogo not null default 'ATIVA',
  criado_em timestamptz not null default now()
);

-- Palavras-chave e abreviações que identificam o tipo de espaço (seção 6.3).
create table public.tipos_espaco (
  id uuid primary key default gen_random_uuid(),
  ordem int not null,
  nome text not null unique,
  chave text not null unique,
  palavras_chave text[] not null default '{}'
);

-- Grafias de endereço que a normalização não une (seção 6.2).
create table public.excecoes_local (
  id uuid primary key default gen_random_uuid(),
  chave_origem text not null unique,
  chave_destino text not null,
  criado_em timestamptz not null default now()
);

-- Catálogo inicial de tipos de espaço (decisão registrada na seção 12).
insert into public.tipos_espaco (ordem, nome, chave, palavras_chave) values
  (1, 'RUA',     'RUA',     array['RUA', 'R']),
  (2, 'AVENIDA', 'AVENIDA', array['AVENIDA', 'AV']),
  (3, 'PRAÇA',   'PRACA',   array['PRAÇA', 'PÇA', 'PRACA', 'PCA']),
  (4, 'ESCOLA',  'ESCOLA',  array['ESCOLA']),
  (5, 'ORLA',    'ORLA',    array['ORLA']);

-- ---------------------------------------------------------------------------
-- Eventos (seção 6.1)
-- ---------------------------------------------------------------------------

create table public.eventos (
  id uuid primary key default gen_random_uuid(),

  -- Identificação
  numero_processo text not null unique,
  solicitacao date not null,
  nome_evento text not null,
  responsavel text not null,

  -- Local
  endereco text not null,
  bairro_texto text not null,
  bairro_id uuid references public.bairros (id),

  -- Montagem e desmontagem: texto original + valores resolvidos (seção 6.4)
  montagem_texto text not null default '',
  montagem_data date not null,
  montagem_minutos int not null check (montagem_minutos between 0 and 1439),
  montagem_informada boolean not null default false,
  desmontagem_texto text not null default '',
  desmontagem_data date not null,
  desmontagem_minutos int not null check (desmontagem_minutos between 0 and 1439),
  desmontagem_informada boolean not null default false,

  -- Datas e horário: texto original + resolução (seções 6.6 e 6.7)
  datas_texto text not null,
  horario_texto text not null,
  horario_padrao_inicio_min int check (horario_padrao_inicio_min between 0 and 1439),
  horario_padrao_fim_min int check (horario_padrao_fim_min between 0 and 2879),
  excecoes_horario jsonb not null default '[]'::jsonb,

  -- Classificação
  natureza_id uuid not null references public.naturezas (id),
  publico_estimado int check (publico_estimado >= 0),
  status status_evento not null default 'PENDENTE',
  observacoes text not null default '',

  -- Derivados (somente leitura, recalculados por trigger)
  tipo_espaco_id uuid references public.tipos_espaco (id),
  local_chave text not null default '',
  grande_porte boolean not null default false,
  busca_texto text not null default '',

  -- Exclusão lógica (RF-1.4: exclusão pelo modal de detalhe, com registro)
  excluido_em timestamptz,
  excluido_por uuid references public.perfis (id),

  -- Auditoria
  criado_por uuid references public.perfis (id),
  criado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id),
  atualizado_em timestamptz not null default now()
);

-- Ocorrências derivadas: um dia por linha, com início e término em
-- America/Maceio. Alimenta calendário, tabela, presença em períodos e a busca.
create table public.evento_ocorrencias (
  evento_id uuid not null references public.eventos (id) on delete cascade,
  data date not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  primary key (evento_id, data)
);

create index idx_ocorrencias_data on public.evento_ocorrencias using gist (tstzrange(inicio, fim, '[)'));
create index idx_ocorrencias_evento on public.evento_ocorrencias (evento_id);

-- Intervalos de ocupação derivados: um por bloco (data isolada ou intervalo),
-- semiaberto [inicio, fim). Base da detecção de conflitos (seção 9).
create table public.evento_ocupacoes (
  evento_id uuid not null references public.eventos (id) on delete cascade,
  num_bloco int not null,
  periodo tstzrange not null,
  primary key (evento_id, num_bloco)
);

create index idx_ocupacoes_periodo on public.evento_ocupacoes using gist (periodo);
create index idx_ocupacoes_evento on public.evento_ocupacoes (evento_id);

-- ---------------------------------------------------------------------------
-- Importações e histórico (seção 6.2, RF-0.7 e RF-4.5)
-- ---------------------------------------------------------------------------

create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  nome_arquivo text not null,
  importado_por uuid not null references public.perfis (id),
  importado_em timestamptz not null default now(),
  linhas_lidas int not null default 0,
  linhas_importadas int not null default 0,
  linhas_rejeitadas int not null default 0,
  desfazer_ate timestamptz not null default now() + interval '7 days'
);

create table public.historico_status (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete cascade,
  anterior status_evento,
  novo status_evento not null,
  por uuid references public.perfis (id),
  em timestamptz not null default now(),
  observacao text not null default ''
);

create index idx_historico_evento on public.historico_status (evento_id, em desc);

-- ---------------------------------------------------------------------------
-- Derivação do Local (seção 6.3)
-- ---------------------------------------------------------------------------

-- Abreviações de logradouro expandidas na chave do local.
create table public.abreviacoes_logradouro (
  abreviacao text primary key,   -- caixa alta, sem acentos
  expandido text not null
);

insert into public.abreviacoes_logradouro (abreviacao, expandido) values
  ('AV', 'AVENIDA'), ('R', 'RUA'), ('PCA', 'PRACA'), ('PC', 'PRACA'),
  ('TV', 'TRAVESSA'), ('TRAV', 'TRAVESSA'), ('ROD', 'RODOVIA'),
  ('ESTR', 'ESTRADA'), ('EST', 'ESTRADA'), ('AL', 'ALAMEDA'),
  ('JR', 'JARDIM'), ('JD', 'JARDIM'), ('CONJ', 'CONJUNTO'), ('CJ', 'CONJUNTO'),
  ('QD', 'QUADRA'), ('LT', 'LOTE'), ('VL', 'VILA');

-- Tokens descartados ou que marcam complemento, como no conversor do front.
create function public.chave_local(endereco text) returns text
language plpgsql stable as $$
declare
  segmentos text[];
  tokens text[];
  t text;
  proximo text;
  i int;
  j int;
  s int;
  expandidos text[] := '{}';
  abreviacao record;
begin
  segmentos := string_to_array(public.chave_comparacao(endereco), ',');

  for s in 1..coalesce(array_length(segmentos, 1), 0) loop
    tokens := regexp_split_to_array(
      btrim(regexp_replace(segmentos[s], '[.,;:()\-/\\]', ' ', 'g')), '\s+'
    );

    if expandidos <> '{}' then
      -- Do segundo segmento em diante, só um número puro é aceito (ex.: "AV. X, 100").
      foreach t in array tokens loop
        if t not in ('N', 'NO', 'SN', 'S', 'SEM', 'NUMERO') then
          exit;
        end if;
      end loop;
      if t is null or t !~ '^\d+$' then
        exit;
      end if;
    end if;

    i := 1;
    while i <= coalesce(array_length(tokens, 1), 0) loop
      t := tokens[i];
      if t = any (array['N', 'NO', 'SN', 'S', 'SEM', 'NUMERO']) then
        i := i + 1;
        continue;
      end if;
      if t = any (array['APTO', 'APARTAMENTO', 'BLOCO', 'CASA', 'SALA', 'LOJA',
                         'ANDAR', 'TERREO', 'FUNDOS', 'GALPAO', 'EDIFICIO', 'ED']) then
        exit;
      end if;

      if t ~ '^\d+$' then
        proximo := tokens[i + 1];
        if proximo is null or proximo = any (array['APTO', 'APARTAMENTO', 'BLOCO', 'CASA',
            'SALA', 'LOJA', 'ANDAR', 'TERREO', 'FUNDOS', 'GALPAO', 'EDIFICIO', 'ED'])
           or proximo ~ '^\d+$' then
          expandidos := array_append(expandidos, t);
          return array_to_string(expandidos, ' ');
        end if;
        select e.expandido into abreviacao from public.abreviacoes_logradouro e
          where e.abreviacao = t;
        expandidos := array_append(expandidos, coalesce(abreviacao.expandido, t));
        i := i + 1;
        continue;
      end if;

      select e.expandido into abreviacao from public.abreviacoes_logradouro e
        where e.abreviacao = t;
      expandidos := array_append(expandidos, coalesce(abreviacao.expandido, t));
      i := i + 1;
    end loop;
  end loop;

  return array_to_string(expandidos, ' ');
end;
$$;

-- Tipo de espaço: compara o primeiro termo (ou os dois primeiros) com as
-- palavras-chave do catálogo; sem correspondência, OUTROS.
create function public.derivar_tipo_espaco(endereco text) returns uuid
language sql stable as $$
  with tokens as (
    select regexp_split_to_array(public.chave_comparacao(endereco), '\s+') as tks
  ),
  prefixos as (
    select
      tks[1] as p1,
      coalesce(tks[1] || ' ' || tks[2], tks[1]) as p2
    from tokens
  )
  select te.id
  from prefixos p
  cross join lateral unnest(
    (select array_agg(te2.id order by te2.ordem) from public.tipos_espaco te2)
  ) as ids
  join public.tipos_espaco te on te.id = ids
  where exists (
    select 1 from unnest(te.palavras_chave) pc
    where public.chave_comparacao(pc) in (p.p1, p.p2)
  )
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Leitura de datas e horários no banco (seções 6.6 e 6.7)
-- ---------------------------------------------------------------------------

-- Blocos de datas: uma data, lista separada por vírgula/ponto e vírgula/E, ou
-- intervalo com À. Erros (data inválida, fim antes do início, > 366 dias)
-- interrompem a gravação com exceção.
create function public.expandir_datas(datas_texto text)
  returns table (tipo text, inicio date, fim date)
language plpgsql stable as $$
declare
  normalizado text;
  partes text[];
  parte text;
  pedacos text[];
  d1 date;
  d2 date;
  vistas date[] := '{}';
begin
  normalizado := public.chave_comparacao(datas_texto);
  partes := regexp_split_to_array(normalizado, ',|;| E ');

  foreach parte in array partes loop
    parte := btrim(parte);
    continue when parte = '';

    if parte ~ ' A ' then
      pedacos := regexp_split_to_array(parte, ' A ');
      d1 := public.ler_data_brasil(btrim(pedacos[1]));
      d2 := public.ler_data_brasil(btrim(pedacos[2]));
      if d1 is null or d2 is null then
        raise exception 'DATA_INVALIDA: %', parte;
      end if;
      if d2 < d1 then
        raise exception 'INTERVALO_INVALIDO: data final anterior a inicial (%)', parte;
      end if;
      if (d2 - d1) + 1 > 366 then
        raise exception 'INTERVALO_LONGO: mais de 366 dias (%)', parte;
      end if;
      tipo := 'INTERVALO'; inicio := d1; fim := d2;
      return next;
    else
      d1 := public.ler_data_brasil(parte);
      if d1 is null then
        raise exception 'DATA_INVALIDA: %', parte;
      end if;
      continue when d1 = any (vistas);  -- data repetida é ignorada (aviso no front)
      vistas := vistas || d1;
      tipo := 'UNICA'; inicio := d1; fim := d1;
      return next;
    end if;
  end loop;
end;
$$;

-- Auxiliar: 'DD/MM/AAAA' (ano obrigatoriamente com 4 dígitos).
create function public.ler_data_brasil(t text) returns date
language plpgsql immutable as $$
declare
  m text[]; dia int; mes int; ano int;
begin
  m := regexp_match(btrim(t), '^(\d{1,2})/(\d{1,2})/(\d{4})$');
  if m is null then return null; end if;
  dia := m[1]::int; mes := m[2]::int; ano := m[3]::int;
  if mes < 1 or mes > 12 then return null; end if;
  begin
    return make_date(ano, mes, dia);
  exception when others then return null;
  end;
end;
$$;

-- Horário: 'HH:MM' → minutos; término anterior ao início indica o dia seguinte.
create function public.ler_hora(t text) returns int
language sql immutable as $$
  select case
    when btrim(t) ~ '^\d{1,2}:\d{2}$'
      and split_part(btrim(t), ':', 1)::int between 0 and 23
      and split_part(btrim(t), ':', 2)::int between 0 and 59
    then split_part(btrim(t), ':', 1)::int * 60 + split_part(btrim(t), ':', 2)::int
    else null
  end;
$$;

-- Campo Horário completo: padrão + exceções por data, separadas por ';'.
-- Devolve uma linha por exceção e uma linha do padrão (colunas do padrão
-- repetidas; use distinct).
create function public.ler_horarios(horario_texto text)
  returns table (
    padrao_inicio int,
    padrao_fim int,
    exc_data date,
    exc_inicio int,
    exc_fim int
  )
language plpgsql stable as $$
declare
  normalizado text;
  segmentos text[];
  segmento text;
  m text[];
  ini int; fim int;
  ini_padrao int := null; fim_padrao int := null;
  tem_padrao boolean := false;
  tem_excecao boolean := false;
  data_atual date;
begin
  normalizado := public.chave_comparacao(horario_texto);
  segmentos := regexp_split_to_array(normalizado, ';');

  foreach segmento in array segmentos loop
    segmento := btrim(segmento);
    continue when segmento = '';

    m := regexp_match(segmento, '^([^:]+):\s*(.+)$');
    if m is not null and position('/' in m[1]) > 0 then
      -- Exceção por data ou intervalo de datas.
      ini := public.ler_hora(split_part(m[2], ' AS ', 1));
      fim := public.ler_hora(split_part(m[2], ' AS ', 2));
      if ini is null or fim is null then
        raise exception 'HORARIO_INVALIDO: %', segmento;
      end if;
      if fim = ini then
        raise exception 'HORARIO_IGUAL: término igual ao início (%)', segmento;
      end if;
      if fim < ini then fim := fim + 1440; end if;
      tem_excecao := true;

      for data_atual in select b.inicio from public.expandir_datas(m[1]) b loop
        exc_data := data_atual; exc_inicio := ini; exc_fim := fim;
        padrao_inicio := ini_padrao; padrao_fim := fim_padrao;
        return next;
      end loop;
    else
      if tem_padrao then
        raise exception 'HORARIO_DUPLICADO: mais de um horário padrão';
      end if;
      ini_padrao := public.ler_hora(split_part(segmento, ' AS ', 1));
      fim_padrao := public.ler_hora(split_part(segmento, ' AS ', 2));
      if ini_padrao is null or fim_padrao is null then
        raise exception 'HORARIO_INVALIDO: %', segmento;
      end if;
      if fim_padrao = ini_padrao then
        raise exception 'HORARIO_IGUAL: término igual ao início (%)', segmento;
      end if;
      if fim_padrao < ini_padrao then fim_padrao := fim_padrao + 1440; end if;
      tem_padrao := true;
    end if;
  end loop;

  if tem_padrao then
    padrao_inicio := ini_padrao; padrao_fim := fim_padrao;
    exc_data := null; exc_inicio := null; exc_fim := null;
    return next;
  end if;
  if not tem_padrao and not tem_excecao then
    raise exception 'HORARIO_AUSENTE: informe HH:MM ÀS HH:MM';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Recálculo dos derivados do evento (trigger)
-- ---------------------------------------------------------------------------

create function public.recalcular_evento() returns trigger
language plpgsql security definer set search_path = public as $$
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
    des_data := ultima.data;
    des_min := extract(hour from ultima.fim at time zone 'America/Maceio') * 60
             + extract(minute from ultima.fim at time zone 'America/Maceio');
  elsif new.desmontagem_texto ~ '^\d{1,2}:\d{2}$' then
    des_min := public.ler_hora(new.desmontagem_texto);
    des_data := case
      when ((extract(hour from ultima.fim at time zone 'America/Maceio') * 60
            + extract(minute from ultima.fim at time zone 'America/Maceio')) % 1440) <= des_min
      then ultima.data
      else ultima.data + 1
    end;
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
    new.observacoes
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

create trigger recalcular_evento_trigger
  before insert or update of
    numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
    montagem_texto, desmontagem_texto, datas_texto, horario_texto,
    natureza_id, publico_estimado, status, observacoes
  on public.eventos
  for each row execute function public.recalcular_evento();

-- Histórico de status (RF-4.5): toda mudança grava quem, quando e observação.
create function public.registrar_historico_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.historico_status (evento_id, anterior, novo, por, observacao)
    values (new.id, old.status, new.status, auth.uid(), new.observacoes);
  end if;
  return new;
end;
$$;

create trigger historico_status_trigger
  after update of status on public.eventos
  for each row execute function public.registrar_historico_status();

-- ---------------------------------------------------------------------------
-- Row Level Security (seção 9)
-- ---------------------------------------------------------------------------

alter table public.perfis enable row level security;
create policy perfis_leitura_proprio on public.perfis for select
  to authenticated using (id = auth.uid() or public.e_admin());
create policy perfis_admin_gerencia on public.perfis for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

alter table public.eventos enable row level security;
create policy eventos_leitura on public.eventos for select
  to authenticated using (excluido_em is null);
create policy eventos_escrita on public.eventos for insert to authenticated with check (true);
create policy eventos_atualizacao on public.eventos for update
  to authenticated using (excluido_em is null);
-- Exclusão lógica: a interface grava excluido_em; DELETE físico só administrador
-- (ex.: desfazer importação, RF-0.9).
create policy eventos_exclusao_admin on public.eventos for delete
  to authenticated using (public.e_admin());

create policy evento_ocorrencias_leitura on public.evento_ocorrencias for select
  to authenticated using (true);
create policy evento_ocorrencias_escrita on public.evento_ocorrencias for all
  to authenticated using (true) with check (true);
create policy evento_ocupacoes_leitura on public.evento_ocupacoes for select
  to authenticated using (true);
create policy evento_ocupacoes_escrita on public.evento_ocupacoes for all
  to authenticated using (true) with check (true);

alter table public.bairros enable row level security;
create policy bairros_leitura on public.bairros for select to authenticated using (true);
create policy bairros_admin on public.bairros for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

alter table public.naturezas enable row level security;
create policy naturezas_leitura on public.naturezas for select to authenticated using (true);
create policy naturezas_admin on public.naturezas for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

alter table public.tipos_espaco enable row level security;
create policy tipos_espaco_leitura on public.tipos_espaco for select to authenticated using (true);
create policy tipos_espaco_admin on public.tipos_espaco for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

alter table public.excecoes_local enable row level security;
create policy excecoes_local_leitura on public.excecoes_local for select to authenticated using (true);
create policy excecoes_local_admin on public.excecoes_local for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

alter table public.abreviacoes_logradouro enable row level security;
create policy abreviacoes_leitura on public.abreviacoes_logradouro for select to authenticated using (true);
create policy abreviacoes_admin on public.abreviacoes_logradouro for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

alter table public.importacoes enable row level security;
create policy importacoes_leitura on public.importacoes for select to authenticated using (true);
create policy importacoes_admin on public.importacoes for all
  to authenticated using (public.e_admin()) with check (public.e_admin());

alter table public.historico_status enable row level security;
create policy historico_leitura on public.historico_status for select to authenticated using (true);
create policy historico_escrita on public.historico_status for insert
  to authenticated with check (true);

-- ---------------------------------------------------------------------------
-- Índices de busca por trecho (seção 8.3)
-- ---------------------------------------------------------------------------

create index idx_eventos_busca_trgm on public.eventos using gin (busca_texto gin_trgm_ops);
create index idx_eventos_processo_trgm on public.eventos using gin (numero_processo gin_trgm_ops);
create index idx_eventos_status on public.eventos (status);
create index idx_eventos_natureza on public.eventos (natureza_id);
create index idx_eventos_bairro on public.eventos (bairro_id);
