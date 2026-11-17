-- ---------------------------------------------------------------------------
-- Marco 5 — Conflitos (Feature 4, seção 7.6)
--
-- 1. Bloqueio de autorização sobreposta (RF-G3/RF-4.3): autorizar um evento
--    cuja ocupação se sobrepõe a outro AUTORIZADO no mesmo local levanta
--    exceção citando o impeditivo. Vale para transições (UPDATE) e para
--    criações já autorizadas (INSERT); importações entram com a flag
--    app.pular_bloqueio_autorizacao, porque a base importada pode conter
--    conflitos pré-existentes (a regra não é restrição da tabela inteira).
-- 2. Detecção sob demanda por período (RF-4.9): grupos encadeados de
--    ocupações sobrepostas por local, com tipo (Crítico, Atenção, Cotação
--    múltipla) e a janela de sobreposição por bloco (RF-4.10). Nada é
--    gravado; recalculada a cada consulta.
-- 3. mudar_status_evento (kanban, RF-4.3): atualiza o status registrando a
--    observação da decisão no histórico em vez do campo observações.
-- 4. importar_lote_eventos (Feature 0): grava lotes com isolamento de erro
--    por linha e libera o bloqueio de autorização dentro do lote.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. Observação da decisão no histórico (RF-4.5)
-- ---------------------------------------------------------------------------

create or replace function public.registrar_historico_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.historico_status (evento_id, anterior, novo, por, observacao)
    values (
      new.id, old.status, new.status, auth.uid(),
      coalesce(nullif(current_setting('app.observacao_status', true), ''), new.observacoes)
    );
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Bloqueio de autorização sobreposta (RF-G3/RF-4.3)
--
-- O gatilho roda AFTER (as ocupações do evento já foram recalculadas pelo
-- recalcular_evento_trigger, que é BEFORE) e compara com as ocupações
-- gravadas de NEW.
-- ---------------------------------------------------------------------------

create function public.verificar_autorizacao_conflitante() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  impedido record;
begin
  -- Excluído logicamente ou não-autorizado: nada a verificar.
  if new.excluido_em is not null or new.status <> 'AUTORIZADO' then
    return null;
  end if;

  -- Importações podem trazer autorizações já conflitantes (seção 7.6).
  if current_setting('app.pular_bloqueio_autorizacao', true) = 'on' then
    return null;
  end if;

  -- Autorizado já existente e sem mudança de local/ocupação não é
  -- revalidado (a regra vale para autorizações novas, não para toda a base).
  if tg_op = 'UPDATE'
    and old.status = 'AUTORIZADO'
    and old.excluido_em is not distinct from new.excluido_em
    and old.local_chave = new.local_chave
    and old.datas_texto = new.datas_texto
    and old.horario_texto = new.horario_texto
    and old.montagem_texto = new.montagem_texto
    and old.desmontagem_texto = new.desmontagem_texto
  then
    return null;
  end if;

  select e.numero_processo, e.nome_evento
    into impedido
  from public.evento_ocupacoes meu
  join public.evento_ocupacoes outro
    on not isempty(meu.periodo * outro.periodo)
  join public.eventos e on e.id = outro.evento_id
  where meu.evento_id = new.id
    and e.id <> new.id
    and e.excluido_em is null
    and e.local_chave = new.local_chave
    and e.status = 'AUTORIZADO'
  limit 1;

  if impedido is not null then
    raise exception 'AUTORIZACAO_BLOQUEADA|%|%: este evento já está autorizado para este local no mesmo período',
      impedido.numero_processo, impedido.nome_evento;
  end if;

  return null;
end;
$$;

create trigger bloqueio_autorizacao_trigger
  after insert or update on public.eventos
  for each row execute function public.verificar_autorizacao_conflitante();

-- ---------------------------------------------------------------------------
-- 3. Detecção por período (RF-4.9): grupos encadeados por local
--
-- Período = mês de referência em America/Maceio; um grupo aparece quando
-- alguma ocupação ativa toca o período (regra 6.6, RF-4.7). A sobreposição
-- é encadeada: A-B e B-C formam um grupo só (balanço corrente do maior fim).
-- ---------------------------------------------------------------------------

create or replace function public.detectar_conflitos(p_ano int, p_mes int)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with janela as (
  select tstzrange(
    make_date(p_ano, p_mes, 1)::timestamp at time zone 'America/Maceio',
    (make_date(p_ano, p_mes, 1) + interval '1 month')::timestamp at time zone 'America/Maceio'
  ) as periodo
),
ocupacoes as (
  select
    e.id as evento_id,
    e.status,
    e.local_chave,
    o.num_bloco,
    o.periodo,
    lower(o.periodo) as inicio,
    upper(o.periodo) as fim
  from public.evento_ocupacoes o
  join public.eventos e on e.id = o.evento_id
  cross join janela j
  where e.excluido_em is null
    and e.status in ('PENDENTE', 'AUTORIZADO')
    and o.periodo && j.periodo
),
ordenadas as (
  select *,
    max(fim) over (
      partition by local_chave
      order by inicio, fim, evento_id
      rows between unbounded preceding and 1 preceding
    ) as fim_anterior
  from ocupacoes
),
raias as (
  select *,
    sum(case when fim_anterior is null or inicio >= fim_anterior then 1 else 0 end)
      over (partition by local_chave order by inicio, fim, evento_id) as raia
  from ordenadas
),
grupos as (
  select
    local_chave,
    raia,
    min(inicio) as grupo_inicio,
    max(fim) as grupo_fim,
    count(distinct evento_id) as total,
    count(distinct evento_id) filter (where status = 'AUTORIZADO') as autorizados
  from raias
  group by local_chave, raia
  having count(distinct evento_id) >= 2
),
tipos as (
  select
    local_chave,
    raia,
    case
      when autorizados >= 2 then 'CRITICO'
      when autorizados = 1 then 'ATENCAO'
      else 'COTACAO_MULTIPLA'
    end as tipo,
    case
      when autorizados >= 2 then 1
      when autorizados = 1 then 2
      else 3
    end as gravidade
  from grupos
),
pares as (
  select
    r1.evento_id,
    r1.num_bloco,
    r1.periodo * r2.periodo as intersecao
  from raias r1
  join raias r2
    on r1.local_chave = r2.local_chave
   and r1.raia = r2.raia
   and r1.evento_id <> r2.evento_id
  where not isempty(r1.periodo * r2.periodo)
),
envelopes as (
  select
    evento_id,
    num_bloco,
    min(lower(intersecao)) as sobre_inicio,
    max(upper(intersecao)) as sobre_fim
  from pares
  group by evento_id, num_bloco
)
select coalesce(
  jsonb_agg(
    jsonb_build_object(
      'chaveLocal', g.local_chave,
      'localExibivel', g.local_chave,
      'bairroTexto', (
        select e.bairro_texto
        from raias r
        join public.eventos e on e.id = r.evento_id
        where r.local_chave = g.local_chave and r.raia = g.raia
        order by r.inicio, r.num_bloco
        limit 1
      ),
      'tipo', t.tipo,
      'janelaInicio', g.grupo_inicio,
      'janelaFim', g.grupo_fim,
      'eventos', (
        select jsonb_agg(
          jsonb_build_object(
            'id', ev.id,
            'numeroProcesso', ev.numero_processo,
            'nomeEvento', ev.nome_evento,
            'status', ev.status,
            'horarioTexto', ev.horario_texto,
            'montagemTexto', ev.montagem_texto,
            'desmontagemTexto', ev.desmontagem_texto,
            'responsavel', ev.responsavel,
            'bairroTexto', ev.bairro_texto,
            'publicoEstimado', ev.publico_estimado,
            'grandePorte', ev.grande_porte,
            'naturezaId', ev.natureza_id,
            'totalBlocos', (
              select count(*) from public.evento_ocupacoes oc where oc.evento_id = ev.id
            ),
            'blocos', (
              select jsonb_agg(
                jsonb_build_object(
                  'eventoId', r.evento_id,
                  'numBloco', r.num_bloco,
                  'blocoInicio', r.inicio,
                  'blocoFim', r.fim,
                  'sobreposicaoInicio', s.sobre_inicio,
                  'sobreposicaoFim', s.sobre_fim
                ) order by r.inicio
              )
              from raias r
              left join envelopes s
                on s.evento_id = r.evento_id and s.num_bloco = r.num_bloco
              where r.evento_id = ev.id
                and r.local_chave = g.local_chave
                and r.raia = g.raia
            )
          ) order by ev.numero_processo
        )
        from (
          select distinct r.evento_id
          from raias r
          where r.local_chave = g.local_chave and r.raia = g.raia
        ) membros
        join public.eventos ev on ev.id = membros.evento_id
      )
    )
    order by t.gravidade, g.grupo_inicio
  ),
  '[]'::jsonb
)
from grupos g
join tipos t on t.local_chave = g.local_chave and t.raia = g.raia
$$;

-- ---------------------------------------------------------------------------
-- 4. Mudança de status pelo kanban (RF-4.3/RF-4.5)
--
-- A observação da decisão vai para o histórico (via GUC lida pelo gatilho),
-- não para o campo observações do evento. O bloqueio de autorização roda
-- normalmente: um movimento para AUTORIZADO sobreposto levanta exceção.
-- ---------------------------------------------------------------------------

create or replace function public.mudar_status_evento(
  p_evento uuid,
  p_novo public.status_evento,
  p_observacao text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  atual uuid;
begin
  if auth.uid() is null then
    raise exception 'SESSAO_AUSENTE: faça login para alterar eventos';
  end if;

  -- A observação é definida ANTES do update: o gatilho registrar_historico_status
  -- dispara dentro deste mesmo UPDATE e lê a GUC neste instante.
  perform set_config('app.observacao_status',
    coalesce(nullif(trim(coalesce(p_observacao, '')), ''), ''), false);

  update public.eventos
    set status = p_novo
    where id = p_evento
      and excluido_em is null
    returning id into atual;

  if atual is null then
    raise exception 'EVENTO_INEXISTENTE: o evento não existe ou foi excluído';
  end if;

  return atual;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Importação por lote com erro isolado por linha (Feature 0)
--
-- Cada linha é gravada com um INSERT próprio; erros de uma linha não derrubam
-- as demais. A flag app.pular_bloqueio_autorizacao permite importar eventos
-- AUTORIZADOS já conflitantes (a base importada pode conter conflitos).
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
      resultado := resultado || jsonb_build_object(
        'indice', indice,
        'erro', sqlerrm
      );
    end;
  end loop;

  return resultado;
end;
$$;

revoke all on function public.detectar_conflitos(int, int) from public;
revoke all on function public.mudar_status_evento(uuid, public.status_evento, text) from public;
revoke all on function public.importar_lote_eventos(jsonb) from public;

grant execute on function public.detectar_conflitos(int, int) to authenticated;
grant execute on function public.mudar_status_evento(uuid, public.status_evento, text) to authenticated;
grant execute on function public.importar_lote_eventos(jsonb) to authenticated;
