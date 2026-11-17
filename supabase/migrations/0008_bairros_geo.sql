-- ---------------------------------------------------------------------------
-- Marco 6 — Catálogo de bairros vinculado ao geojson (RF-3.6)
--
-- Popula o catálogo `bairros` com os 51 polígonos versionados em
-- src/assets/geo/bairros.json (propriedade BAIRRO, caixa alta sem acentos).
--   chave  = BAIRRO (caixa alta, sem acentos) — mesma normalização de
--            public.chave_comparacao, então a comparação ignora acentos;
--   nome   = grafia de exibição (pt-BR, com acentos);
--   apelidos = grafias alternativas frequentes (ex.: TABULEIRO DO MARTINS).
-- Depois vincula eventos.bairro_id pelo mesmo critério do trigger de
-- normalização (chave ou apelido, comparação sem acentos). Os triggers de
-- usuário ficam desabilitados dentro desta transação para o backfill não
-- reescrever atualizado_em nem apagar/recriar ocorrências.
-- ---------------------------------------------------------------------------

begin;

insert into public.bairros (nome, chave, apelidos, poligono_vinculado)
values
  ('Antares', 'ANTARES', '{}', true),
  ('Área Rural', 'AREA RURAL', '{}', true),
  ('Barro Duro', 'BARRO DURO', '{}', true),
  ('Bebedouro', 'BEBEDOURO', '{}', true),
  ('Benedito Bentes', 'BENEDITO BENTES', '{}', true),
  ('Bom Parto', 'BOM PARTO', '{}', true),
  ('Canaã', 'CANAA', '{}', true),
  ('Centro', 'CENTRO', '{}', true),
  ('Chã da Jaqueira', 'CHA DA JAQUEIRA', '{}', true),
  ('Chã de Bebedouro', 'CHA DE BEBEDOURO', '{}', true),
  ('Cidade Universitária', 'CIDADE UNIVERSITARIA', '{}', true),
  ('Clima Bom', 'CLIMA BOM', '{}', true),
  ('Cruz das Almas', 'CRUZ DAS ALMAS', '{}', true),
  ('Farol', 'FAROL', '{}', true),
  ('Feitosa', 'FEITOSA', '{}', true),
  ('Fernão Velho', 'FERNAO VELHO', '{}', true),
  ('Garça Torta', 'GARCA TORTA', '{}', true),
  ('Gruta de Lourdes', 'GRUTA DE LOURDES', '{}', true),
  ('Guaxuma', 'GUAXUMA', '{}', true),
  ('Ipioca', 'IPIOCA', '{}', true),
  ('Jacarecica', 'JACARECICA', '{}', true),
  ('Jacintinho', 'JACINTINHO', '{}', true),
  ('Jaraguá', 'JARAGUA', '{}', true),
  ('Jardim Petrópolis', 'JARDIM PETROPOLIS', '{}', true),
  ('Jatiúca', 'JATIUCA', ARRAY['PRAIA DE JATIUCA', 'PRAIA DA JATIUCA']::text[], true),
  ('Levada', 'LEVADA', '{}', true),
  ('Mangabeiras', 'MANGABEIRAS', '{}', true),
  ('Mutange', 'MUTANGE', '{}', true),
  ('Ouro Preto', 'OURO PRETO', '{}', true),
  ('Pajuçara', 'PAJUCARA', ARRAY['PRAIA DA PAJUCARA', 'PRAIA DE PAJUCARA']::text[], true),
  ('Pescaria', 'PESCARIA', '{}', true),
  ('Petrópolis', 'PETROPOLIS', '{}', true),
  ('Pinheiro', 'PINHEIRO', '{}', true),
  ('Pitanguinha', 'PITANGUINHA', '{}', true),
  ('Poço', 'POCO', '{}', true),
  ('Ponta da Terra', 'PONTA DA TERRA', '{}', true),
  ('Ponta Grossa', 'PONTA GROSSA', '{}', true),
  ('Ponta Verde', 'PONTA VERDE', ARRAY['PRAIA DA PONTA VERDE', 'PRAIA DE PONTA VERDE']::text[], true),
  ('Pontal da Barra', 'PONTAL DA BARRA', ARRAY['PRAIA DO PONTAL']::text[], true),
  ('Prado', 'PRADO', '{}', true),
  ('Riacho Doce', 'RIACHO DOCE', '{}', true),
  ('Rio Novo', 'RIO NOVO', '{}', true),
  ('Santa Amélia', 'SANTA AMELIA', '{}', true),
  ('Santa Lúcia', 'SANTA LUCIA', '{}', true),
  ('Santo Amaro', 'SANTO AMARO', '{}', true),
  ('Santos Dumont', 'SANTOS DUMONT', '{}', true),
  ('São Jorge', 'SAO JORGE', '{}', true),
  ('Serraria', 'SERRARIA', '{}', true),
  ('Tabuleiro dos Martins', 'TABULEIRO DOS MARTINS', ARRAY['TABULEIRO DO MARTINS']::text[], true),
  ('Trapiche da Barra', 'TRAPICHE DA BARRA', '{}', true),
  ('Vergel do Lago', 'VERGEL DO LAGO', '{}', true)
on conflict (chave) do update
   set nome = excluded.nome,
       apelidos = excluded.apelidos,
       poligono_vinculado = true;

-- Backfill dos vínculos já existentes (bairro_texto -> bairro_id).
alter table public.eventos disable trigger user;

update public.eventos e
   set bairro_id = b.id
  from public.bairros b
 where b.chave = public.chave_comparacao(e.bairro_texto)
    or public.chave_comparacao(e.bairro_texto) = any (
         select public.chave_comparacao(a) from unnest(b.apelidos) as a
       );

alter table public.eventos enable trigger user;

select (select count(*) from public.bairros)                 as bairros_no_catalogo,
       (select count(*) from public.bairros where poligono_vinculado) as bairros_com_poligono,
       (select count(*) from public.eventos where bairro_id is not null) as eventos_vinculados,
       (select count(*) from public.eventos where bairro_id is null)     as eventos_sem_bairro;

commit;
