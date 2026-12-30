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

## Documentação

Documentação vigente, baseada no código e nas migrations atuais:

- [Arquitetura e padrões](docs/01-arquitetura-e-padroes.md)
- [Banco de dados e regras de negócio](docs/02-banco-de-dados-e-regras-negocio.md)
- [Especificação de API e RPC](docs/03-especificacao-api-rpc.md)
- [Fluxos funcionais e operação](docs/04-fluxos-funcionais-e-operacao.md)
- [Implantação e infraestrutura](docs/05-guia-implantacao-e-infraestrutura.md)
- [Manual do usuário SEMSC](docs/06-manual-do-usuario-semsc.md)
- [LGPD — cenário Cloud](docs/lgpd/01-cenario-cloud-vercel-supabase/)
- [LGPD — cenário self-hosted](docs/lgpd/02-cenario-self-hosted-on-premise/)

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
npm run test:bundle  # orçamento do bundle (gzip) pós-build — roda no CI
npm run test:e2e   # Playwright (Chromium); ver seção "E2E" abaixo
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
e2e/         Playwright — fluxos de ponta a ponta (login, navegação, dashboard)
scripts/     CLI Node fora do bundle (checagem de orçamento do bundle)
```

## E2E (Playwright)

`npm run test:e2e` sobe o dev server na porta 5199 e roda os testes de
`e2e/`. Os testes públicos (redirecionamento para /login, erro de
credenciais) sempre rodam. Os autenticados exigem um usuário de teste:

1. Crie o usuário QA (ele não deve permanecer no projeto remoto):
   `sed "s/DEFINIR_UMA_SENHA_FORTE/<senha>/" scripts/qa-e2e-criar.sql > /tmp/qa-criar.sql && supabase db query --remote --yes -f /tmp/qa-criar.sql`
2. `E2E_EMAIL=qa-e2e@example.com E2E_PASSWORD=<senha> npm run test:e2e`
3. Remova-o: `supabase db query --remote --yes -f scripts/qa-e2e-remover.sql`

Sem `E2E_EMAIL`/`E2E_PASSWORD`, os testes autenticados são pulados
graciosamente (os públicos continuam rodando). O CI não executa o E2E
autenticado por não ter credenciais do projeto.

## Marcos

1. ✅ **Fundação** — scaffold, ESLint (.vue burros), auth, esquema do banco,
   catálogos, normalização, campos derivados, ocorrências e ocupações.
2. ✅ **Importação de CSV (Feature 0) + componente de tabela.**
3. ✅ **Tabela mensal** — linha rascunho, formulário de novo evento, modal de
   detalhe com edição/exclusão e verificação prévia de conflitos de bairro.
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
7. ✅ **Endurecimento** — a11y: skip link "Pular para o conteúdo principal"
   (`<main id="conteudo-principal" tabindex="-1">` em todas as telas) e
   contraste de textos pequenos elevado (cinzas #52606d/#667085, ≥ 5:1 em
   fundo branco). E2E: suíte Playwright (`e2e/`) cobrindo redirecionamento
   de visitantes, erro de login acessível (`role="alert"`), dashboard
   (cartões + mapa), navegação entre visões e a ausência do indicador
   "Bairro não mapeado" quando zerado; testes autenticados via
   `E2E_EMAIL`/`E2E_PASSWORD` com usuário QA descartável
   (`scripts/qa-e2e-*.sql`). Desempenho: orçamento de bundle no CI
   (`scripts/verificar-bundle.mjs`: entry ≤ 120 KB gzip, DashboardView ≤ 60 KB
   gzip, AdminView ≤ 45 KB gzip) e preconnect/meta description no `index.html`. Segurança: RLS
   confirmado nas 12 tabelas públicas; migração `0010` revoga EXECUTE de
   anon/PUBLIC nas RPCs internas (testado via HTTP: `dashboard_agregados`
   anônima → 401; `e_admin()` permanece acessível para as policies);
   `.env.example` sem segredos (a senha de banco que constava no histórico
   precisa ser rotacionada); headers de segurança + CSP em `vercel.json`
   (script-src 'self', frame-ancestors 'none', HSTS, cache imutável de
   /assets/); `vitest` 5.x (elimina advisories críticos do tinypool) e
   `npm audit --omit=dev` = 0 no CI. Advisories restantes (picomatch,
   ReDoS) são dev-only, sem correção na faixa atual, aceitos.
8. ✅ **Área administrativa (`/admin`, só para ADMIN/SUDO)** — item
   "Administração" na barra superior, visível apenas para administradores.
   Abas: Importação (atalho + registro das cargas), Bairros (criação e
   apelidos), Naturezas (criar/renomear/ativar/inativar), Tipos de espaço
   (palavras-chave, com reclassificação dos eventos existentes no banco e
   relatório de prefixos OUTROS), Exceções de local, Abreviações de
   logradouro, Impedimentos (bloqueio de eventos por local e período —
   obra, determinação superior; o banco recusa gravar/editar/autorizar
   eventos sobrepostos), Documentos (quatro diretores/cargos/matrículas do
   alvará), Usuários (papéis EQUIPE/ADMIN/LEITURA/SUDO — SUDO mascarado como ADMIN
   para os demais, nome completo/CPF usados na
   assinatura da declaração e identificador de até 5 caracteres dos documentos
   emitidos), além de "Meus dados" no menu do usuário. Banco: migrações `0011`
   (tabela `impedimentos`, triggers `recalcular_impedimento`/
   `verificar_impedimento`, RPCs `reclassificar_tipo_espaco` e
   `prefixos_outros`), `0029` (`perfis.nome_completo/cpf`, RPC
   `atualizar_meu_perfil` e tabela `diretores_alvara`), `0030`
   (`eventos.cpf_cnpj/estrutura`), `0031` (`perfis.identificador_doc`), `0032`/`0033`
   (`SUDO` e troca de papéis), `0034`/`0035` (`LEITURA` somente consulta e
   listagem de usuários mascarada por RPC), `0036`/`0037` (modelos de
   documentos no bucket privado `confeccao_docs` do Supabase Storage, com
   leitura restrita a ADMIN via `pode_escrever()`, limite de 5 MB e MIME
   restrito a `.docx`) e `0038` (RPC administrativa de exclusão lógica de
   eventos).
9. ✅ **Exportação institucional** — seleção por checkbox na tabela (persiste
   entre páginas e filtros), atalhos para autorizados do filtro e de sex–dom,
   aviso de itens não autorizados e saída em planilha `.xlsx` no padrão da
   SEMSC, PDF/impressão A4 paisagem ou resumo copiável. Excel e impressão
   abrem com o cabeçalho institucional (brasão de Maceió + SEMSC/DCS/CGCAP/
   GALEPS), repetido em todas as páginas. O `exceljs` entra por `import()`
   dinâmico (chunk próprio) e cada exportação é registrada em
   `auditoria_acesso` (LGPD).
