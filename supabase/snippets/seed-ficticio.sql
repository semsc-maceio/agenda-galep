-- ---------------------------------------------------------------------------
-- Dados fictícios para teste manual da aplicação (Agenda de Eventos SEMSC).
--
-- Cobre: os cinco status, todas as naturezas, os cinco tipos de espaço, eventos
-- de grande porte, várias datas no mês, intervalo de datas, exceção de horário,
-- montagem/desmontagem explícitas e assumidas, evento que cruza a meia-noite,
-- evento que começa em novembro e termina em dezembro, dia com mais de 10
-- eventos (paginação do modal do dia) e conflitos de local propositais.
--
-- Uso:  npx supabase db query --remote --yes -f supabase/snippets/seed-ficticio.sql
-- Limpeza: delete from public.eventos where numero_processo like 'TESTE %';
--
-- As datas ficam em torno de novembro de 2026 (mês corrente do ambiente).
-- ---------------------------------------------------------------------------

begin;

-- Reaplica do zero: remove apenas os registros fictícios de execuções anteriores.
delete from public.eventos where numero_processo like 'TESTE %';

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
  -- Outubro: pano de fundo para navegação e continuação para 01/11.
  ('TESTE 01/2026', '2026-10-25', 'FESTA DE HALLOWEEN DA ORLA', 'CARLOS PEREIRA',
   'ORLA DE PAJUÇARA', 'PAJUÇARA', '20:00', '', '31/10/2026', '22:00 ÀS 02:00',
   'SOCIAL', '800', 'AUTORIZADO', 'Cruza a meia-noite: aparece em 01/11 como continuação.'),
  ('TESTE 02/2026', '2026-10-01', 'FEIRA DE ARTESANATO', 'ANA SOUZA',
   'PRAÇA DOS MARTÍRIOS', 'CENTRO', '', '', '24/10/2026 A 25/10/2026', '09:00 ÀS 17:00',
   'FEIRA', '300', 'AUTORIZADO', 'Intervalo de dois dias.'),

  -- Novembro: início do mês.
  ('TESTE 03/2026', '2026-10-20', 'CORRIDA DA CIDADE', 'BRUNO LIMA',
   'AVENIDA DA PAZ', 'PONTA VERDE', '05:00', '14:00', '01/11/2026', '08:00 ÀS 12:00',
   'CORRIDA', '5000', 'AUTORIZADO', 'Evento de grande porte com público acima de 500.'),
  ('TESTE 04/2026', '2026-10-28', 'MOSTRA DE TEATRO', 'CLARA MENDES',
   'RUA DO COMÉRCIO', 'CENTRO', '', '', '03/11/2026', '19:00 ÀS 22:00',
   'CULTURAL', '200', 'PENDENTE', ''),
  ('TESTE 05/2026', '2026-10-30', 'FESTA DE NOSSA SENHORA', 'JOSÉ DA SILVA',
   'PRAÇA DA IGREJA', 'CENTRO', '', '', '05/11/2026 A 08/11/2026', '18:00 ÀS 22:00',
   'RELIGIOSO', '400', 'PENDENTE', 'Novena e procissão.'),
  ('TESTE 06/2026', '2026-10-30', 'CAMPEONATO DE FUTEBOL', 'DIEGO ROCHA',
   'ESTÁDIO REI PELÉ', 'TABULEIRO DO MARTINS', '09:00', '18:00', '06/11/2026', '10:00 ÀS 17:00',
   'ESPORTIVO', '1200', 'PENDENTE', ''),
  ('TESTE 07/2026', '2026-11-01', 'FEIRA GASTRONÔMICA', 'ELISA COSTA',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '07/11/2026, 14/11/2026 E 21/11/2026', '18:00 ÀS 22:00',
   'FEIRA', '900', 'AUTORIZADO', 'Três datas no mês; conflito de local no dia 14.'),
  ('TESTE 08/2026', '2026-11-02', 'AÇÃO SOCIAL NO BAIRRO', 'FÁBIO ALVES',
   'ESCOLA MUNICIPAL SÃO JOSÉ', 'CRUZ DAS ALMAS', '', '', '10/11/2026', '14:00 ÀS 18:00',
   'SOCIAL', '150', 'PENDENTE', ''),
  ('TESTE 09/2026', '2026-11-03', 'PALESTRA SOBRE SAÚDE', 'GABRIELA NUNES',
   'ESCOLA ESTADUAL DOM PEDRO', 'FAROL', '', '', '12/11/2026', '09:00 ÀS 11:00',
   'OUTROS', '80', 'INDEFERIDO', 'Indeferido por falta de alvará.'),
  ('TESTE 10/2026', '2026-11-04', 'SHOW DE MÚSICA', 'HEITOR BARROS',
   'ORLA DE PONTA VERDE', 'PONTA VERDE', '14:00', '02:00', '13/11/2026', '20:00 ÀS 23:30',
   'CULTURAL', '2500', 'PENDENTE', 'Precisa de isolamento acústico e banheiros químicos.'),
  ('TESTE 34/2026', '2026-11-01', 'EXPOSIÇÃO DE FOTOGRAFIA', 'HELENA ROCHA',
   'RUA DO COMÉRCIO', 'CENTRO', '', '', '07/11/2026 A 09/11/2026', '10:00 ÀS 18:00',
   'AÇÃO CULTURAL', '180', 'AUTORIZADO', 'Ocupa três dias seguidos.'),
  ('TESTE 35/2026', '2026-11-02', 'ENSAIO ABERTO DE CORAL', 'IGOR SALES',
   'TEATRO MUNICIPAL', 'CENTRO', '', '', '15/11/2026', '17:00 ÀS 19:00',
   'CULTURAL', '', 'PENDENTE', 'Sem tipo de espaço reconhecido no endereço.'),

  -- Dia 14/11 com 13 eventos no total (força a segunda página do modal do dia).
  ('TESTE 11/2026', '2026-11-05', 'CORRIDA DO SOL', 'ISABELA FREITAS',
   'ORLA DE JATIÚCA', 'JATIÚCA', '', '', '14/11/2026', '07:00 ÀS 09:00',
   'CORRIDA', '700', 'AUTORIZADO', ''),
  ('TESTE 12/2026', '2026-11-05', 'FEIRA DA AGRICULTURA', 'JOÃO BATISTA',
   'PRAÇA DO MERCADO', 'CENTRO', '', '', '14/11/2026', '08:00 ÀS 10:00',
   'FEIRA', '300', 'AUTORIZADO', ''),
  ('TESTE 13/2026', '2026-11-05', 'MUTIRÃO DE LIMPEZA', 'KARINA LOPES',
   'RUA DA PRAIA', 'PAJUÇARA', '', '', '14/11/2026', '09:00 ÀS 11:00',
   'SOCIAL', '120', 'PENDENTE', ''),
  ('TESTE 14/2026', '2026-11-06', 'CONTAÇÃO DE HISTÓRIAS', 'LUCAS MARTINS',
   'ESCOLA MUNICIPAL SÃO JOSÉ', 'CRUZ DAS ALMAS', '', '', '14/11/2026', '10:00 ÀS 12:00',
   'AÇÃO CULTURAL', '60', 'PENDENTE', ''),
  ('TESTE 15/2026', '2026-11-06', 'TORNEIO DE VÔLEI', 'MARIANA REIS',
   'AVENIDA BEIRA-MAR', 'PONTA VERDE', '', '', '14/11/2026', '11:00 ÀS 13:00',
   'ESPORTIVO', '200', 'AUTORIZADO', ''),
  ('TESTE 16/2026', '2026-11-06', 'ENCONTRO DE CARROS ANTIGOS', 'NELSON PRADO',
   'PRAÇA DOS MARTÍRIOS', 'CENTRO', '', '', '14/11/2026', '12:00 ÀS 14:00',
   'OUTROS', '350', 'IRREGULAR', 'Documentação incompleta.'),
  ('TESTE 17/2026', '2026-11-07', 'ENCONTRO DE JOVENS', 'OTÁVIO GOMES',
   'PRAÇA DA FÉ', 'BENEDITO BENTES', '', '', '14/11/2026', '14:00 ÀS 16:00',
   'RELIGIOSO', '450', 'PENDENTE', ''),
  ('TESTE 18/2026', '2026-11-07', 'OFICINA DE DANÇA', 'PAULA ANDRADE',
   'ESCOLA DE ARTES', 'JATIÚCA', '', '', '14/11/2026', '15:00 ÀS 17:00',
   'AÇÃO CULTURAL', '90', 'DESISTENTE', 'Solicitante desistiu do evento.'),
  ('TESTE 19/2026', '2026-11-08', 'DOAÇÃO DE ALIMENTOS', 'RAFAEL COUTO',
   'RUA DO SOL', 'CENTRO', '', '', '14/11/2026', '16:00 ÀS 18:00',
   'SOCIAL', '100', 'PENDENTE', ''),
  ('TESTE 20/2026', '2026-11-08', 'FEIRA NOTURNA', 'SANDRA VIEIRA',
   'PRACA MULTIEVENTOS', 'PAJUÇARA', '', '', '14/11/2026', '18:00 ÀS 20:00',
   'FEIRA', '600', 'AUTORIZADO', 'Mesmo local de outros eventos: conflito esperado.'),
  ('TESTE 21/2026', '2026-11-08', 'SARAU DA PRAÇA', 'TIAGO MOURA',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '14/11/2026', '19:00 ÀS 21:00',
   'CULTURAL', '220', 'PENDENTE', 'Conflito de local com a feira noturna.'),
  ('TESTE 22/2026', '2026-11-09', 'LUTA DE JIU-JITSU', 'ÚRSULA PIRES',
   'GINÁSIO MUNICIPAL', 'TABULEIRO DO MARTINS', '', '', '14/11/2026', '20:00 ÀS 22:00',
   'ESPORTIVO', '500', 'PENDENTE', ''),

  -- Dia atual e resto do mês.
  ('TESTE 23/2026', '2026-11-10', 'APRESENTAÇÃO CULTURAL', 'VITOR HUGO',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '16/11/2026', '19:00 ÀS 22:00',
   'CULTURAL', '700', 'AUTORIZADO', 'Evento no dia atual.'),
  ('TESTE 24/2026', '2026-11-12', 'FEIRA DE LIVROS', 'WANESSA DIAS',
   'PRAÇA DO LIVRO', 'CENTRO', '', '', '18/11/2026', '08:00 ÀS 12:00',
   'FEIRA', '250', 'PENDENTE', ''),
  ('TESTE 25/2026', '2026-11-15', 'FESTIVAL DE MÚSICA', 'YURI CASTRO',
   'ORLA DE PAJUÇARA', 'PAJUÇARA', '20/11/2026 12:00', '22/11/2026 23:59',
   '20/11/2026 A 22/11/2026', '18:00 ÀS 23:00; 21/11/2026: 14:00 ÀS 23:00',
   'CULTURAL', '3000', 'AUTORIZADO', 'Exceção de horário no dia 21.'),
  ('TESTE 26/2026', '2026-11-16', 'CAMPANHA DE VACINAÇÃO', 'ZÉLIA FERRAZ',
   'ESCOLA MUNICIPAL SÃO JOSÉ', 'CRUZ DAS ALMAS', '', '', '24/11/2026', '10:00 ÀS 16:00',
   'SOCIAL', '300', 'IRREGULAR', ''),
  ('TESTE 27/2026', '2026-11-16', 'CINEMA NA PRAÇA', 'ANDRÉ LIMA',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '26/11/2026', '19:00 ÀS 21:00',
   'CULTURAL', '500', 'PENDENTE', ''),
  ('TESTE 28/2026', '2026-11-17', 'CONFERÊNCIA DE EDUCAÇÃO', 'BEATRIZ NUNES',
   'ESCOLA ESTADUAL DOM PEDRO', 'FAROL', '', '', '28/11/2026', '08:00 ÀS 18:00',
   'OUTROS', '400', 'PENDENTE', ''),
  ('TESTE 29/2026', '2026-11-18', 'FESTA DA COMUNIDADE', 'CAIO FERREIRA',
   'RUA DA UNIÃO', 'BENEDITO BENTES', '', '', '29/11/2026', '16:00 ÀS 20:00',
   'SOCIAL', '350', 'DESISTENTE', ''),

  -- Cruza para dezembro (aparece em 01/12 como continuação).
  ('TESTE 30/2026', '2026-11-19', 'VIGÍLIA DE FIM DE ANO', 'DANIELA SANTOS',
   'PRAÇA DA FÉ', 'BENEDITO BENTES', '', '01/12/2026 03:00', '30/11/2026', '22:00 ÀS 01:00',
   'RELIGIOSO', '600', 'PENDENTE', 'Começa em novembro e termina em dezembro.'),

  -- Dezembro: navegação e continuação.
  ('TESTE 31/2026', '2026-11-20', 'FEIRA DE NATAL', 'EDUARDO MELO',
   'PRAÇA MULTIEVENTOS', 'PAJUÇARA', '', '', '05/12/2026', '09:00 ÀS 12:00',
   'FEIRA', '1200', 'AUTORIZADO', ''),
  ('TESTE 32/2026', '2026-11-20', 'SHOW DE NATAL', 'FERNANDA LIMA',
   'ORLA DA PRAIA', 'PONTA VERDE', '', '', '12/12/2026', '19:00 ÀS 23:00',
   'CULTURAL', '4000', 'AUTORIZADO', ''),
  ('TESTE 33/2026', '2026-11-21', 'MISSA DE NATAL', 'GUSTAVO PIRES',
   'PRAÇA DA IGREJA', 'CENTRO', '', '', '25/12/2026', '10:00 ÀS 12:00',
   'RELIGIOSO', '', 'PENDENTE', '')
) as v (
  numero_processo, solicitacao, nome_evento, responsavel, endereco, bairro_texto,
  montagem_texto, desmontagem_texto, datas_texto, horario_texto,
  natureza, publico_estimado, status, observacoes
)
join public.naturezas n on n.nome = v.natureza;

select
  (select count(*) from public.eventos where numero_processo like 'TESTE %') as eventos,
  (select count(*)
     from public.evento_ocorrencias o
     join public.eventos e on e.id = o.evento_id
    where e.numero_processo like 'TESTE %') as ocorrencias,
  (select count(distinct o.data)
     from public.evento_ocorrencias o
     join public.eventos e on e.id = o.evento_id
    where e.numero_processo like 'TESTE %'
      and o.data between '2026-11-01' and '2026-11-30') as dias_com_evento_em_novembro,
  (select count(*)
     from public.evento_ocupacoes a
     join public.evento_ocupacoes b on a.evento_id < b.evento_id and a.periodo && b.periodo
     join public.eventos ea on ea.id = a.evento_id
     join public.eventos eb on eb.id = b.evento_id
    where ea.local_chave = eb.local_chave
      and ea.local_chave <> ''
      and ea.numero_processo like 'TESTE %') as pares_conflitantes;

commit;
