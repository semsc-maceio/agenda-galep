# Agenda de Eventos SEMSC

Sistema que substitui a planilha de eventos autorizados da Secretaria Municipal
de Segurança Cidadã (SEMSC) de Maceió: calendário, tabela mensal, kanban de
conflitos e dashboard com mapa coroplético. Veja a especificação técnica em
`docs/` ou no documento anexo do projeto.

## Stack

- **Front-end:** Vue 3 + TypeScript (Composition API), Vite, Vue Router, Pinia.
- **Back-end:** Supabase (Postgres, Auth, RLS, RPC, triggers).
- **Mapa:** Leaflet + GeoJSON dos bairros (`src/assets/geo/bairros.json`).
- **Hospedagem:** Vercel (front) + Supabase (dados).

## Convenção de ouro do front-end: arquivos .vue burros

Todo `.vue` contém apenas template, props/emits tipados e a chamada ao
composable pareado (`composables/use*.ts`) — **nenhuma lógica no arquivo .vue**.
A regra é fiscalizada pelo ESLint (`eslint-rules/vue-no-logic.mjs`) e o CI
reprova qualquer lógica em `.vue` ou uso de `any`.

## Comandos

```bash
npm install        # instalar dependências
npm run dev        # servidor de desenvolvimento
npm run lint       # ESLint
npm run typecheck  # vue-tsc (strict)
npm test           # Vitest (conversores de datas, normalização…)
npm run build      # build de produção
```

## Configuração do ambiente

1. Copie `.env.example` para `.env.local` e preencha com o projeto Supabase do
   ambiente (dev ou produção — projetos separados, seção 9 da especificação).
2. Aplique as migrações: `supabase db push --remote` (ou `supabase/migrations/*.sql`).
3. (Opcional) Popule eventos fictícios para testar as visões:
   `supabase db query --remote --yes -f supabase/snippets/seed-ficticio.sql`.
   Para remover depois: `delete from public.eventos where numero_processo like 'TESTE %';`.

## Estrutura

```
src/
  types/       tipos de domínio (evento, catálogo, conflito, visão)
  utils/       normalização, datas/horários (America/Maceio), formatação
  services/    cliente Supabase e serviços por domínio
  stores/      Pinia (auth, cache mensal, navegação)
  composables/ toda a lógica das telas (um por componente .vue)
  components/  componentes burros (ui, layout, tabela, calendário, kanban…)
  views/       telas por visão
supabase/
  migrations/  esquema, catálogos, triggers de normalização e derivados
```

## Marcos

1. ✅ **Fundação** — scaffold, ESLint (.vue burros), auth, esquema do banco,
   catálogos, normalização, campos derivados, ocorrências e ocupações.
2. ✅ **Importação de CSV (Feature 0) + componente de tabela.**
3. ✅ **Tabela mensal** — linha rascunho, formulário de novo evento, modal de
   detalhe com edição/exclusão e verificação prévia de conflitos de local.
4. ✅ **Calendário** — grade mensal, indicadores por status, modal do dia e
   modais empilhados.
5. ✅ **Conflitos** — detecção no banco (`detectar_conflitos`), kanban por
   local/horário com faixas de atenção e histórico de status.
6. ✅ **Dashboard** — cartões "Próximos 7 dias" e "Eventos no mês" com
   contagem por status (clique leva à tabela filtrada), filtros combináveis
   em E lógico (ano/mês, bairro, status, natureza; ano nulo = todos os anos),
   mapa coroplético por bairro (escala verde → amarelo → laranja → vermelho
   relativa ao bairro com mais eventos no filtro, hover, contorno azul
   para seleção, "Bairro não mapeado" em rosa — exibido quando há pelo
   menos 1 registro) e RPC `dashboard_agregados`
   (só contagens, nunca linhas de eventos).
7. Endurecimento: a11y, E2E, desempenho, segurança.
