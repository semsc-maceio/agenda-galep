-- ---------------------------------------------------------------------------
-- Conflitos para testar os três tipos (RF-4.1 a RF-4.9).
-- Adiciona 22 eventos CONF_* que geram CRITICO, ATENCAO e COTACAO_MULTIPLA
-- em novembro e dezembro de 2026.
--
-- Uso: npx supabase db query --remote --yes -f supabase/snippets/seed-conflitos.sql
-- Limpeza: delete from public.eventos where numero_processo like 'CONF_%';
-- ---------------------------------------------------------------------------

select set_config('app.pular_bloqueio_autorizacao', 'on', false);
begin;

-- Remove apenas os novos registros de execuções anteriores
delete from public.eventos where numero_processo like 'CONF_%';

-- ---------------------------------------------------------------------------
-- GRUPOS CRITICO: >= 2 AUTORIZADOS no mesmo local/horário (grande porte >= 500)
-- ---------------------------------------------------------------------------
-- 1. ARENA MACEIO - nov 2026 (CRITICO)
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_CRITICO_01', '2026-11-01', 'SHOW INTERNACIONAL POP', 'PRODUTOR A',
   'ARENA MACEIO', 'JATIÚCA', '', '', '15/11/2026', '20:00 ÀS 23:00',
   'CULTURAL', '5000', 'AUTORIZADO', 'Grande porte - conflito crítico com 02'),
  ('CONF_CRITICO_02', '2026-11-02', 'FINAL DE CAMPEONATO', 'PRODUTOR B',
   'ARENA MACEIO', 'JATIÚCA', '', '', '15/11/2026', '19:00 ÀS 22:00',
   'ESPORTIVO', '8000', 'AUTORIZADO', 'Grande porte - conflito crítico com 01'),
  ('CONF_CRITICO_03', '2026-11-03', 'FESTIVAL DE VERÃO', 'PRODUTOR C',
   'ARENA MACEIO', 'JATIÚCA', '', '', '15/11/2026', '21:00 ÀS 01:00',
   'CULTURAL', '3000', 'PENDENTE', 'Grande porte - terceiro evento no mesmo local/horário')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- 2. CENTRO DE CONVENCÕES MACEIO - nov 2026 (CRITICO)
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_CRITICO_04', '2026-11-05', 'CONGRESSO MÉDICO NACIONAL', 'ORG A',
   'CENTRO DE CONVENCÕES MACEIO', 'JARAGUÁ', '', '', '20/11/2026 A 22/11/2026', '08:00 ÀS 18:00',
   'OUTROS', '1200', 'AUTORIZADO', 'Intervalo 3 dias - grande porte'),
  ('CONF_CRITICO_05', '2026-11-06', 'FEIRA DE TECNOLOGIA', 'ORG B',
   'CENTRO DE CONVENCÕES MACEIO', 'JARAGUÁ', '', '', '21/11/2026', '09:00 ÀS 17:00',
   'FEIRA', '1500', 'AUTORIZADO', 'Sobrepõe 21/11 com congresso - conflito crítico com 04')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- ---------------------------------------------------------------------------
-- GRUPOS ATENCAO: 1 AUTORIZADO + PENDENTE no mesmo local/horário (não grande porte)
-- ---------------------------------------------------------------------------
-- 3. PARQUE MUNICIPAL - nov 2026 (ATENCAO)
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_ATENCAO_01', '2026-11-10', 'PIQUENIQUE COMUNITÁRIO', 'MORADORES A',
   'PARQUE MUNICIPAL', 'FAROL', '', '', '25/11/2026', '10:00 ÀS 14:00',
   'SOCIAL', '100', 'PENDENTE', 'Não grande porte - atenção com 02'),
  ('CONF_ATENCAO_02', '2026-11-11', 'YOGA AO AR LIVRE', 'INSTRUTOR B',
   'PARQUE MUNICIPAL', 'FAROL', '', '', '25/11/2026', '08:00 ÀS 12:00',
   'ESPORTIVO', '50', 'AUTORIZADO', 'Não grande porte - atenção com 01 (mesmo local, horário sobreposto)')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- 4. BIBLIOTECA PÚBLICA - nov 2026 (ATENCAO)
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_ATENCAO_03', '2026-11-15', 'LANÇAMENTO DE LIVRO', 'AUTOR X',
   'BIBLIOTECA PÚBLICA MUNICIPAL', 'CENTRO', '', '', '28/11/2026', '18:00 ÀS 20:00',
   'CULTURAL', '40', 'AUTORIZADO', 'Não grande porte'),
  ('CONF_ATENCAO_04', '2026-11-16', 'RODA DE LEITURA', 'PROF Y',
   'BIBLIOTECA PÚBLICA MUNICIPAL', 'CENTRO', '', '', '28/11/2026', '19:00 ÀS 21:00',
   'CULTURAL', '30', 'PENDENTE', 'Não grande porte - atenção (mesmo local, horário sobreposto)')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- ---------------------------------------------------------------------------
-- GRUPOS COTACAO_MULTIPLA: 2+ PENDENTES no mesmo local/horário (sem AUTORIZADO)
-- ---------------------------------------------------------------------------
-- 5. TEATRO DE ARENA - múltiplas cotações (dias diferentes, mesmo horário)
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_COTACAO_01', '2026-11-01', 'PEÇA TEATRAL A', 'COMPANHIA A',
   'TEATRO DE ARENA', 'JARAGUÁ', '', '', '15/11/2026', '19:00 ÀS 21:00',
   'CULTURAL', '200', 'PENDENTE', 'Cotação 1'),
  ('CONF_COTACAO_02', '2026-11-02', 'PEÇA TEATRAL B', 'COMPANHIA B',
   'TEATRO DE ARENA', 'JARAGUÁ', '', '', '15/11/2026', '19:00 ÀS 21:00',
   'CULTURAL', '180', 'PENDENTE', 'Cotação 2'),
  ('CONF_COTACAO_03', '2026-11-03', 'PEÇA TEATRAL C', 'COMPANHIA C',
   'TEATRO DE ARENA', 'JARAGUÁ', '', '', '15/11/2026', '19:00 ÀS 21:00',
   'CULTURAL', '220', 'PENDENTE', 'Cotação 3'),
  ('CONF_COTACAO_04', '2026-11-04', 'PEÇA TEATRAL D', 'COMPANHIA D',
   'TEATRO DE ARENA', 'JARAGUÁ', '', '', '15/11/2026', '19:00 ÀS 21:00',
   'CULTURAL', '150', 'PENDENTE', 'Cotação 4')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- 6. QUADRA POLIESPORTIVA - múltiplas cotações
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_COTACAO_05', '2026-11-10', 'TORNEIO FUTSAL A', 'LIGA A',
   'QUADRA POLIESPORTIVA MUNICIPAL', 'TABULEIRO DO MARTINS', '', '', '16/11/2026', '18:00 ÀS 22:00',
   'ESPORTIVO', '100', 'PENDENTE', 'Cotação 1'),
  ('CONF_COTACAO_06', '2026-11-11', 'TORNEIO FUTSAL B', 'LIGA B',
   'QUADRA POLIESPORTIVA MUNICIPAL', 'TABULEIRO DO MARTINS', '', '', '16/11/2026', '18:00 ÀS 22:00',
   'ESPORTIVO', '120', 'PENDENTE', 'Cotação 2'),
  ('CONF_COTACAO_07', '2026-11-12', 'TORNEIO FUTSAL C', 'LIGA C',
   'QUADRA POLIESPORTIVA MUNICIPAL', 'TABULEIRO DO MARTINS', '', '', '16/11/2026', '18:00 ÀS 22:00',
   'ESPORTIVO', '90', 'PENDENTE', 'Cotação 3')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- ---------------------------------------------------------------------------
-- EXTRA: exceção de horário (dezembro 2026)
-- ---------------------------------------------------------------------------
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_EXC_01', '2026-11-20', 'EVENTO COM EXCEÇÃO', 'ORG X',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '05/12/2026 A 07/12/2026', '18:00 ÀS 22:00; 06/12/2026: 14:00 ÀS 20:00',
   'CULTURAL', '300', 'PENDENTE', 'Exceção de horário - 06/12'),
  ('CONF_EXC_02', '2026-11-21', 'OUTRO EVENTO EXCEÇÃO', 'ORG Y',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '06/12/2026', '15:00 ÀS 19:00',
   'CULTURAL', '250', 'PENDENTE', 'Sobrepõe a exceção do evento anterior')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- ---------------------------------------------------------------------------
-- EXTRA: eventos que cruzam meia-noite
-- ---------------------------------------------------------------------------
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_MIDNIGHT_01', '2026-11-22', 'BALADA VIRADA', 'DJ A',
   'CLUBE NOTURNO CENTRO', 'CENTRO', '', '', '14/11/2026', '23:00 ÀS 03:00',
   'CULTURAL', '400', 'PENDENTE', 'Cruza meia-noite'),
  ('CONF_MIDNIGHT_02', '2026-11-23', 'AFTER HOURS', 'DJ B',
   'CLUBE NOTURNO CENTRO', 'CENTRO', '', '', '15/11/2026', '01:00 ÀS 05:00',
   'CULTURAL', '200', 'AUTORIZADO', 'Cruza meia-noite - sobrepõe madrugada')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- ---------------------------------------------------------------------------
-- EXTRA: conflitos entre dezembro e novembro (testa recarregar mês vizinho)
-- ---------------------------------------------------------------------------
insert into public.eventos (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza_id, publico_estimado, status, observacoes
)
select
  v.numero_processo,
  v.solicitacao::date,
  v.nome_evento,
  v.responsavel,
  v.endereco,
  v.bairro_texto,
  v.montagem_texto,
  v.desmontagem_texto,
  v.datas_texto,
  v.horario_texto,
  n.id,
  nullif(v.publico_estimado, '')::int,
  v.status::public.status_evento,
  v.observacoes
from (values
  ('CONF_DEZ_01', '2026-11-26', 'FEIRA DEZEMBRO', 'ORG A',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '01/12/2026', '09:00 ÀS 12:00',
   'FEIRA', '400', 'PENDENTE', 'Dezembro - teste recarregar mês vizinho'),
  ('CONF_DEZ_02', '2026-11-27', 'OUTRA FEIRA DEZEMBRO', 'ORG B',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '01/12/2026', '10:00 ÀS 13:00',
   'FEIRA', '350', 'AUTORIZADO', 'Dezembro - conflito no mesmo local/dia/horário')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

-- ---------------------------------------------------------------------------
-- Resumo
-- ---------------------------------------------------------------------------
select
  (select count(*) from public.eventos where numero_processo like 'CONF_%') as novos_eventos,
  (select count(*) from public.eventos where numero_processo like 'TESTE %') as eventos_teste_originais,
  (select count(*) from public.eventos) as total_eventos,
  (select count(*) from public.evento_ocorrencias o
     join public.eventos e on e.id = o.evento_id
    where e.numero_processo like 'CONF_%') as total_ocorrencias,
  (select count(*)
     from public.evento_ocupacoes a
     join public.evento_ocupacoes b on a.evento_id < b.evento_id and a.periodo && b.periodo
     join public.eventos ea on ea.id = a.evento_id
     join public.eventos eb on eb.id = b.evento_id
    where ea.local_chave = eb.local_chave
      and ea.local_chave <> '') as pares_conflitantes;

commit;
