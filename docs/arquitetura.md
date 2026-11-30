# Agenda de Eventos SEMSC — Documentação Técnica

> Documento vivo do projeto **Agenda de Eventos SEMSC** (Maceió/AL), sistema de
> gestão de autorizações para eventos públicos.

---

## Sumário

1. [Visão geral e stack](#1-visão-geral-e-stack)
2. [Arquitetura do sistema](#2-arquitetura-do-sistema)
3. [Padrões e convenções de código](#3-padrões-e-convenções-de-código)
4. [Camada de banco de dados (Supabase / PostgreSQL)](#4-camada-de-banco-de-dados-supabase--postgresql)
5. [Fluxo de importação end-to-end](#5-fluxo-de-importação-end-to-end)
6. [Funcionalidades e módulos](#6-funcionalidades-e-módulos)
   - 6.1 [Autenticação e autorização](#61-autenticação-e-autorização)
   - 6.2 [Calendário mensal](#62-calendário-mensal)
   - 6.3 [Tabela mensal](#63-tabela-mensal)
   - 6.4 [Dashboard e mapa coroplético](#64-dashboard-e-mapa-coroplético)
   - 6.5 [Kanban de conflitos](#65-kanban-de-conflitos)
   - 6.6 [Importação CSV](#66-importação-csv)
   - 6.7 [Modais de detalhe e edição](#67-modais-de-detalhe-e-edição)
   - 6.8 [Área administrativa](#68-área-administrativa)
7. [Fluxos de dados e sincronização](#7-fluxos-de-dados-e-sincronização)
8. [Qualidade, testes e processo](#8-qualidade-testes-e-processo)
9. [Deploy e infraestrutura](#9-deploy-e-infraestrutura)
10. [Glossário rápido](#10-glossário-rápido)
11. [Referências](#11-referências)

---

## 1. Visão geral e stack

### 1.1 Finalidade

O sistema substitui a planilha de eventos autorizados da Secretaria Municipal
de Segurança Cidadã (SEMSC) de Maceió: calendário, tabela mensal, kanban de
conflitos, dashboard com mapa coroplético e importação de planilha. Cada
evento pertence a um **processo** (número de processo administrativo) que
descreve a ocorrência, o local, a montagem e a desmontagem. A autorização de
um evento para um local depende do status de outros eventos no **mesmo local**,
no **mesmo período** — a detecção de conflito é feita sobre intervalos de
ocupação sobrepostos.

### 1.2 Stack

| Camada | Tecnologia | Observação |
|---|---|---|
| Frontend | Vue 3 (Composition API) + TypeScript | `<script setup lang="ts">`, strict mode |
| Estado reativo | Pinia | stores de auth, cache de eventos, cache de conflitos |
| Roteamento | Vue Router | `createWebHistory`, guarda global |
| HTTP / Auth / DB | Supabase JS (`@supabase/supabase-js`) | PostgREST + Auth + Postgres (RPC) |
| Mapa | Leaflet + GeoJSON dos bairros | `src/assets/geo/bairros.json` |
| Build | Vite | `npm run build` |
| Deploy | Vercel | `vercel.json` (headers de segurança) |
| Banco | PostgreSQL + `unaccent` + `pg_trgm` | via Supabase |
| Testes | Vitest (unit) + Playwright (E2E) | |

### 1.3 Topologia

```
┌─────────────────────────────┐
│ Browser (Vue 3 SPA)           │
│  views → composables →       │
│  services → supabase-js      │
└──────────────┬──────────────┘
               │ HTTPS (PostgREST/RPC, Auth)
               ▼
┌──────────────────────────────────┐
│ Supabase                        │
│  auth.users → perfis (trigger)  │
│  eventos, ocorrencias, ocupacoes│
│  bairros, naturezas, tipos_esp. │
│  importacoes, historico_status  │
│  RPCs: dashboard_agregados,     │
│  detectar_conflitos, …          │
└──────────────┬─────────────────┘
               │
               ▼
┌─────────────────────────────┐
│ Vercel (static hosting)      │
└─────────────────────────────┘
```

A aplicação é uma SPA pura: não há backend próprio; o Postgres é a fonte da
verdade e todos os cálculos derivados são feitos no banco, com exceção do que é
apresentado apenas ao próprio usuário durante a prévia da importação.

---

## 2. Arquitetura do sistema

### 2.1 Bootstrap

Fluxo de inicialização:

```
src/main.ts
  └─ createApp(App).use(createPinia()).use(router).mount('#app')
        └─ App.vue
              ├─ BarraSuperior (só se !rotaPublica)
              ├─ <RouterView />
              └─ RodapeApp (só se !rotaPublica)
                    └─ useAppShell(): visaoAtiva, rotaPublica, trocarVisao, sair
```

1. `src/main.ts` cria a instância do app com Pinia e Vue Router e monta o
   `App.vue` (importa `leaflet/dist/leaflet.css` e `src/assets/main.css`).
2. `src/services/supabase.ts` cria o cliente com a **chave pública (anon)**.
   Valida a existência de `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no
   boot (via `.env.local`; `.env.example` fica versionado).
3. O `useAuthStore` (`src/stores/auth.ts`) inicializa a sessão do Supabase
   (`getSession` + `onAuthStateChange`), restaura o papel do usuário na tabela
   `perfis` e expõe `autenticado` e `eAdmin`.
4. A `router.beforeEach` (`src/router/index.ts`) aguarda o store e aplica a
   política de rotas:

   - `/login` marcada `publica: true`;
   - rotas de visão (`/calendario`, `/tabela`, `/kanban`, `/dashboard`) exigem
     sessão autenticada;
   - `/importacao` e `/admin` marcam `requerAdmin: true` (só `ADMIN`);
   - usuário autenticado tentando acessar rota pública é redirecionado para
     `/calendario`;
   - usuário não autenticado em rota protegida vai para `/login` com query
     `de` (rota original);
   - usuário sem papel `ADMIN` vai para `/calendario`.

### 2.2 Camada de componentes: "Vue burro"

Convenção central do projeto (regra customizada do ESLint,
`eslint-rules/vue-no-logic.mjs`):

> Dentro de `<script setup>` só é permitido: imports; declarações de props/emits;
> e **uma única chamada** a um composable cujo nome começa com `use`.

Qualquer lógica reativa (ref, computed, watch, funções, condições, loops,
chamadas soltas) vive em um composable — nunca no `.vue`. Componentes são
burros: props entrando e saindo, slots, classes e labels. O lint reprova o
contrário (e o CI usa `--max-warnings=0`).

### 2.3 Composables como unidade de lógica

Cada feature de estado possui um composable que:

1. cria refs/computeds locais;
2. consome Pinia stores e serviços de dados;
3. expõe uma interface tipada (`XxxApi`) para a view.

Mapeamento das visões → composables:

| Visão | Rota | Composable principal |
|---|---|---|
| Login | `/login` | `useLogin` |
| Calendário | `/calendario` | `useCalendario` |
| Tabela mensal | `/tabela` | `useTabelaMensal` |
| Kanban conflitos | `/kanban` | `useKanban` |
| Dashboard | `/dashboard` | `useDashboard` |
| Importação | `/importacao` | `useImportacao` (+ filhos) |
| Administração | `/admin` | `useAdmin` (abas via `?aba=`) + `useAdmin*` por aba |
| Shell/layout | — | `useAppShell`, `useBarraSuperior` |

Composables transversais: `useMaximizado`, `useModal`, `useModalDia`,
`useEdicaoEventos`, `useFormularioEvento`, `useDetalheEvento`, `useLogin`.
Composables da área administrativa (`composables/admin/`):
`useAdminImportacao`, `useAdminBairros`, `useAdminNaturezas`,
`useAdminTiposEspaco`, `useAdminExcecoes`, `useAdminAbreviacoes`,
`useAdminImpedimentos`, `useAdminUsuarios`.

### 2.4 Serviços (camada de dados)

- `src/services/supabase.ts` — cliente singleton.
- `src/services/eventos.ts` — leitura (`carregarEventosDoMes`, `buscarEmTodos`,
  `carregarEvento`, `anosDisponiveis`).
- `src/services/eventos-mutacoes.ts` — escrita (`criarEvento`, `atualizarEvento`,
  `excluirEvento`, `verificarConflitos`, `traduzirErroBanco`).
- `src/services/conflitos.ts` — `detectarConflitos`, `mudarStatus`,
  `carregarHistorico`.
- `src/services/importacao.ts` — regras puras (reconhecimento de cabeçalho,
  validação por linha).
- `src/services/importacao-db.ts` — catálogos, gravação em lotes, registro de
  importação.
- `src/services/admin.ts` — área administrativa: catálogos (bairro,
  natureza, tipo de espaço), exceções, abreviações, impedimentos, usuários
  e histórico de importações.
- `src/services/dashboard.ts` — chamada RPC e normalização do resultado.

### 2.5 Stores (Pinia)

- `stores/auth.ts` — sessão do usuário + papel (`EQUIPE`/`ADMIN`), com flag de
  inicialização e listener de mudanças de sessão.
- `stores/cacheEventos.ts` — cache por chave `AAAA-MM` de `EventosDoMes`
  (eventos + ocorrências). Deduplica chamadas simultâneas, gera estados por mês,
  invalida tudo após importação/edição.
- `stores/cacheConflitos.ts` — cache por `AAAA-MM` de grupos de conflito, com
  contagem de geração (anti-stale) para descartar respostas antigas.

### 2.6 Views e componentes

Cada view combina composable + componentes burros em
`src/views/` (`CalendarioView.vue`, `TabelaView.vue`, `KanbanView.vue`,
`DashboardView.vue`, `ImportacaoView.vue`, `AdminView.vue`, `LoginView.vue`) e
`src/components/` (subpastas `calendario/`, `tabela/`, `dashboard/`,
`kanban/`, `importacao/`, `admin/`, `layout/`, `ui/`).

---

## 3. Padrões e convenções de código

### 3.1 TypeScript

- `strict: true` (configurações de build), zero `any` (verificável por lint).
- Tipos nomeados em `src/types/*` com interfaces readonly.
- Modelos de erro e resultado tipados (ex.: `EstadoTabela`,
  `ResultadoValidacao`, `PedidoMover`).

### 3.2 Nomenclatura

- Composables: `useNomesEmCaixaAlta.ts` (ex.: `useTabelaMensal`).
- Componentes: PascalCase.
- Stores: camelCase do Pinia (`auth`, `cacheEventos`, `cacheConflitos`).
- Funções puras em `utils/`: camelCase com sufixos descritivos (`parseDatas`,
  `construirCalendario`, `montarRaias`).

### 3.3 Estado

- Estado de servidor: **não há estado de servidor no front** — todo dado vem de
  RPC ou queries PostgREST e fica em stores/cache ou em refs locais.
- Estado de UI local: refs/computeds nos composables.
- Estado compartilhado entre telas do mesmo mês: stores Pinia.

### 3.4 Erros

- Erros de banco chegam como string com prefixo semântico (ex.:
  `DATA_INVALIDA: …`, `HORARIO_AUSENTE: …`, `IMPEDIMENTO|motivo|início|fim`) e
  são traduzidos para português amigável por `traduzirErroBanco` (impedimentos
  via `traduzirErroImpedimento`).

### 3.5 Qualidade / gate

Gate completo do projeto (executado antes de commit):

```bash
npx vitest run              # testes unitários
npx vue-tsc -b              # type-check
npx eslint . --max-warnings=0
npm run build               # vite build
npm run test:bundle         # orçamento de bundle
```

E2E (Playwright): testes autenticados só rodam com credenciais
`E2E_EMAIL`/`E2E_PASSWORD`; sem elas os testes autenticados pulam.

---

## 4. Camada de banco de dados (Supabase / PostgreSQL)

### 4.1 Migrações (`supabase/migrations/`)

| Arquivo | Conteúdo |
|---|---|
| `0001_schema.sql` | Base: extensões (`unaccent`, `pg_trgm`), enums, normalização, perfis, catálogos, eventos, ocorrências, ocupações, importações, histórico, RLS, índices |
| `0002_primeira_data.sql` | Coluna derivada `primeira_data` + trigger |
| `0003_edicao.sql` | RPC `conflitos_previstos` (verificação prévia de conflitos do formulário) |
| `0004_catalogo_naturezas.sql` | Trigger de chave normalizada dos catálogos + seed de naturezas |
| `0005_corrige_insert_evento.sql` | FKs de ocorrências/ocupações viram `deferrable initially deferred` |
| `0006_corrige_desmontagem.sql` | Correção das regras de montagem/desmontagem (incluindo desmontagem após meia-noite) |
| `0007_conflitos.sql` | Marco 5: bloqueio de autorização sobreposta, `detectar_conflitos`, `mudar_status_evento`, `importar_lote_eventos` com `app.pular_bloqueio_autorizacao`, histórico com observação via GUC |
| `0008_bairros_geo.sql` | Marco 6: catálogo de bairros vinculado ao GeoJSON — backfill dos 51 polígonos e vínculo de `eventos.bairro_id` |
| `0009_dashboard.sql` | Marco 6: RPC `dashboard_agregados` (cartões, contagens por status e por bairro) |
| `0010_revoga_exec_anon.sql` | Marco 7 (segurança): revoga `EXECUTE` de `anon`/`PUBLIC` nas RPCs internas |
| `0011_area_admin.sql` | Marco 8 (administração): tabela `impedimentos` + RPCs `reclassificar_tipo_espaco` e `prefixos_outros` + triggers de bloqueio (`verificar_impedimento`) e recálculo (`recalcular_impedimento`) |
| `0012_locais_parecidos.sql` | Catálogo `excecoes_local` aplicado por `chave_local` (com cadeias e recálculo dos eventos/impedimentos existentes) + RPC `locais_parecidos_previstos` para a prévia avisar sobre grafias parecidas |

### 4.2 Enums

- `status_evento`: `PENDENTE`, `AUTORIZADO`, `INDEFERIDO`, `DESISTENTE`, `IRREGULAR`;
- `situacao_catalogo`: `ATIVA`, `INATIVA`;
- `papel_usuario`: `EQUIPE`, `ADMIN`.

### 4.3 Tabelas principais

| Tabela | Responsabilidade |
|---|---|
| `perfis` | 1:1 com `auth.users` (trigger `ao_cadastrar_usuario`); `email`, `papel` |
| `bairros` | `nome`, `chave` (normalizada), `apelidos[]`, `poligono_vinculado` |
| `naturezas` | `nome`, `chave`, `situacao` |
| `tipos_espaco` | `ordem`, `nome`, `chave`, `palavras_chave[]` |
| `excecoes_local` | Reajustes de grafia de logradouro (`chave_origem` → `chave_destino`) |
| `abreviaturas_logradouro` | `abreviacao` → `expandido` (AV → AVENIDA, R → RUA, …) |
| `eventos` | Registro central: identificação, local, montagem/desmontagem, datas/horário, classificação, status, observações; **derivados** (`tipo_espaco_id`, `local_chave`, `grande_porte`, `busca_texto`, `primeira_data`) e **exclusão lógica** (`excluido_em`, `excluido_por`) |
| `evento_ocorrencias` | Ocorrência por dia (`evento_id`, `data`, `inicio`, `fim` timestamptz) com índice GIST |
| `evento_ocupacoes` | Intervalo de ocupação por bloco (`evento_id`, `num_bloco`, `periodo tstzrange`) com índice GIST |
| `importacoes` | Registro de execução: arquivo, contagens, `desfazer_ate` (7 dias) |
| `historico_status` | `evento_id`, `anterior`, `novo`, `por`, `em`, `observacao` |
| `impedimentos` | Marco 8: bloqueio de eventos por local e período (`endereco_base`, `local_chave` derivada, `motivo`, `inicio`/`fim` timestamptz, `ativo`, auditoria) |

### 4.4 Funções e triggers (fonte da verdade)

- **Normalização**: `normalizar_texto` (caixa alta, espaços) e `chave_comparacao`
  (normalização + `unaccent`, usada em catálogos e busca).
- **Local**: `normalizar_local` (expande abreviações, separa logradouro/número)
  e `chave_local` (aplica o catálogo `excecoes_local`, seguindo cadeias, sobre
  a chave normalizada), `derivar_tipo_espaco` (palavras-chave → tipo de espaço;
  sem correspondência, nulo).
- **Datas**: `ler_data_brasil`, `expandir_datas` (blocos separados por `,`, `;` ou
  ` E `; intervalo com ` A `). Erros com prefixo: `DATA_INVALIDA`,
  `INTERVALO_INVALIDO`, `INTERVALO_LONGO` (>366 dias).
- **Horário**: `ler_horarios` (padrão `HH:MM ÀS HH:MM` + exceções por data).
  Erros: `HORARIO_AUSENTE`, `HORARIO_INVALIDO`, `HORARIO_IGUAL`, `HORARIO_DUPLICADO`.
- **Trigger `recalcular_evento`** (`BEFORE INSERT OR UPDATE OF …`) — função
  `SECURITY DEFINER` que:
  - normaliza textos;
  - vincula `bairro_id` por chave/apelido;
  - resolve datas/horários e levanta exceções descritivas em caso de erro;
  - deleta/re-insere **ocorrências** (um dia por linha, `America/Maceio`);
  - resolve montagem/desmontagem e re-insere **ocupações** (um bloco por
    intervalo de datas, `[)`), montagem estende o primeiro bloco, desmontagem o último;
  - atualiza `local_chave`, `tipo_espaco_id`, `grande_porte`, `busca_texto`,
    `primeira_data` e auditoria.
- **Trigger `registrar_historico_status`** (`AFTER UPDATE OF status`) grava a
  mudança anterior→novo em `historico_status`.
- **Trigger `recalcular_impedimento`** (`BEFORE INSERT OR UPDATE OF` nos
  impedimentos, migração 0011) normaliza o endereço/motivo e deriva o
  `local_chave` pela mesma regra dos eventos.
- **Trigger `verificar_impedimento`** (`AFTER INSERT OR UPDATE OF` nos
  eventos, migração 0011) recusa a gravação/edição e a entrada em
  `AUTORIZADO` quando a ocupação do evento se sobrepõe a um impedimento
  ativo no mesmo local; importa com a flag `app.pular_bloqueio_autorizacao`.
- **Trigger `recalcular_chaves_por_excecao`** (`AFTER INSERT OR UPDATE OR
  DELETE` em `excecoes_local`, migração 0012) recalcula `local_chave` dos
  eventos e impedimentos afetados, para a exceção valer imediatamente também
  sobre os registros já gravados.

### 4.5 Row Level Security

Políticas por tabela (todas `TO authenticated`):

| Tabela | SELECT | INSERT/UPDATE | DELETE |
|---|---|---|---|
| `perfis` | próprio registro ou `e_admin()` | só `ADMIN` | — |
| `eventos` | leitura exige `excluido_em IS NULL`; escrita liberada a `authenticated`; update exige `excluido_em IS NULL` | com check | só `ADMIN` |
| `evento_ocorrencias` / `evento_ocupacoes` | liberadas a `authenticated` | liberadas | — |
| `bairros`, `naturezas`, `tipos_espaco`, `excecoes_local`, `abreviaturas_logradouro` | leitura liberada; escrita só `ADMIN` | só `ADMIN` | — |
| `importacoes` | leitura liberada; escrita só `ADMIN` | só `ADMIN` | — |
| `historico_status` | leitura liberada | insert liberado | — |
| `impedimentos` | leitura liberada; escrita só `ADMIN` | só `ADMIN` | só `ADMIN` |

A exclusão é **lógica**: o front grava `excluido_em/excluido_por`; DELETE físico
é restrito a `ADMIN`.

### 4.6 Funções RPC

| Função | Papel |
|---|---|
| `importar_lote_eventos(jsonb)` | Recebe lote de linhas (máx. 500) e faz INSERT com isolamento de erro por linha; devolve `{ indice, erro }` por rejeitada. Importações entram com a flag `app.pular_bloqueio_autorizacao`. |
| `detectar_conflitos(int, int)` | Retorna grupos de conflitos por ano/mês: chave de local, janela de sobreposição, eventos envolvidos, tipo (`CRITICO`/`ATENCAO`/`COTACAO_MULTIPLA`). |
| `mudar_status_evento(uuid, status_evento, text)` | Transiciona status, registra em `historico_status` (observação via GUC) e aplica o bloqueio de autorização conflitante. |
| `conflitos_previstos(text, text[], uuid)` | Verifica conflitos do rascunho por bairro e período (não por endereço); `p_ignorar` evita auto-conflito. |
| `locais_parecidos_previstos(text, text[], uuid)` | Devolve eventos no mesmo período cujo Local é parecido (tokens contidos, conectivos ignorados), para a prévia avisar sobre grafias que a normalização não uniu; não bloqueia a gravação. |
| `dashboard_agregados(...)` | Agregados do dashboard: próximos 7 dias, mês corrente, contagens por status, por bairro e catálogo sem polígono. |
| `reclassificar_tipo_espaco()` | Marco 8: reclassifica os eventos existentes quando o catálogo de tipos de espaço muda (seção 6.3 da spec); devolve quantos mudaram. Só `ADMIN`. |
| `prefixos_outros(int)` | Marco 8: prefixos mais frequentes classificados como OUTROS, para ampliar o catálogo (seção 6.3 da spec). Só `ADMIN`. |
| `e_admin()` | `SECURITY DEFINER`: checagem do papel do usuário autenticado (usada nas policies). |

As RPCs novas do marco 8 têm `EXECUTE` revogado de `PUBLIC`/`anon` e liberado
para `authenticated`; a checagem de papel (`e_admin()`) fica dentro de cada
função (migração 0011).

### 4.7 Índices

- GIST em ranges de ocorrência/ocupação (`tstzrange`).
- `busca_texto` com **GIN + `pg_trgm`** (busca por trecho, seção 8.3 da spec) e
  GIN em `numero_processo`.
- Parcial em `(local_chave) where excluido_em is null`.

---

## 5. Fluxo de importação end-to-end

Caminho completo de uma linha de importação (Feature 0):

```
Arquivo CSV
   │
   ▼
┌─────────────────────────────────────────────────────────────┐
│ 1. Leitura (utils/csv.ts)                                     │
│    decodificarCsv (UTF-8/BOM/cp1252; UTF-16 rejeitado)       │
│    detectarSeparador (; , TAB)                               │
│    parseCsv (RFC 4180: aspas, escapes, quebras de linha)     │
└─────────────────────────────────────────────────────────────┘
   │
   ▼
┌─────────────────────────────────────────────────────────────┐
│ 2. Mapa de cabeçalho (services/importacao.ts)                │
│    CAMPOS_CSV (14 campos + OBSERVAÇÕES) + ALIASES_CABECALHO  │
└─────────────────────────────────────────────────────────────┘
   │
   ▼
┌─────────────────────────────────────────────────────────────┐
│ 3. Validação (services/importacao.ts → validarLinhas)        │
│    obrigatórios, processo único no arquivo, processo já      │
│    cadastrado (processosExistentes), datas, horários,        │
│    montagem/desmontagem, público, status, natureza/bairro    │
│    contra os catálogos + decisões tomadas na prévia          │
└─────────────────────────────────────────────────────────────┘
   │
   ▼
┌─────────────────────────────────────────────────────────────┐
│ 4. Prévia (useImportacao → ImportacaoPrevia)                 │
│    Decisões: natureza EXISTENTE/NOVA/IGNORAR; bairro         │
│    EXISTENTE/DESCONHECER (salva apelido)                     │
└─────────────────────────────────────────────────────────────┘
   │
   ▼
┌─────────────────────────────────────────────────────────────┐
│ 5. Confirmação (useImportacao.confirmarGravacao)             │
│    - cria naturezas novas (criarNatureza)                    │
│    - salva apelidos de bairro (adicionarApelidoBairro)      │
│    - revalida tudo com as decisões aplicadas                 │
│    - grava em lotes de 500 via RPC importar_lote_eventos     │
│    - gera CSV de rejeitadas (cabeçalho original + MOTIVO)    │
│    - registra a importação (tabela importacoes)              │
│    - invalida o cacheEventos (nenhuma visão mostra dado velho)│
└─────────────────────────────────────────────────────────────┘
   │
   ▼
┌─────────────────────────────────────────────────────────────┐
│ 6. Banco (RPC importar_lote_eventos)                         │
│    INSERT com erro isolado por linha; devolve {indice, erro} │
│    com mensagens prefixadas (DATA_INVALIDA, HORARIO_AUSENTE, │
│    DUPLICATE KEY, AUTORIZACAO_BLOQUEADA…)                    │
└─────────────────────────────────────────────────────────────┘
```

Detalhes:

- Limites do front: 25 MB e 50 mil linhas por arquivo.
- A gravação é em lotes de 500 linhas via RPC (jsonb com array de objetos),
  com erro isolado por linha — uma rejeitada não interrompe o lote.
- O CSV de rejeitadas preserva o cabeçalho original + coluna `MOTIVO`.
- Após a gravação, `cacheEventos.invalidar()` invalida todos os meses carregados.
- Nada é gravado antes da confirmação.

---

## 6. Funcionalidades e módulos

### 6.1 Autenticação e autorização

- Login por e-mail/senha via Supabase Auth (sem cadastro aberto; contas criadas
  pelo administrador).
- Trigger `ao_cadastrar_usuario` cria o registro em `perfis` automaticamente com
  papel `EQUIPE`.
- Política RLS: tentativa de SELECT/UPDATE/DELETE em `eventos` exige usuário
  autenticado; exclusão lógica e DELETE físico restritos a `ADMIN`.
- Guard global de rotas (`requerAdmin` em `/importacao` e `/admin`).

### 6.2 Calendário mensal

- Composable `useCalendario` + `utils/calendario` (`construirCalendario`: semanas,
  resumos por dia, marcadores por status, continuação).
- Navegação por mês/ano com persistência na URL (`?ano=&mes=`); "hoje" em
  `America/Maceio` (`hojeMaceio`).
- Dias de mês vizinho aparecem atenuados (`calendario__dia--fora`); ao abrir um
  dia de mês vizinho, carrega o cache do mês correspondente sem tirar a grade do
  lugar.
- Modal do dia (`useModalDia`) reutiliza a tabela de eventos do dia.
- Indicador de conflito por célula (`rotuloConflitoDia`); clique abre o kanban no
  grupo do evento.
- Altura fixa do cartão (≈670 px): grade com `height: 670px`; as linhas da semana
  distribuem `1fr`; meses com 6 linhas usam `.calendario--compacto` (menor
  padding/fonte) para caber na mesma altura.
- Modo **maximizado** (`useMaximizado` + `BotaoMaximizar` + classe
  `.cartao--maximizado`): o cartão ocupa a viewport inteira (z-index 80, acima da
  barra superior; abaixo dos modais). Esc ou botão restauram. Em maximizado, a
  grade do calendário preenche a área útil.

### 6.3 Tabela mensal

- Composable `useTabelaMensal` + `utils/tabela` (paginação, ordenação, busca,
  filtros).
- Escopo: `MES` (padrão) ou `TODOS` (busca em servidor via `buscarEmTodos`,
  `busca_texto` com trigram; mínimo de 2 caracteres).
- Debounce de 150 ms na busca; token de cancelamento para não sobrescrever
  respostas antigas; reset de página ao mudar escopo/ordenação/filtros.
- Filtros combináveis (status, natureza, tipo de espaço, grande porte),
  sincronizados na URL (`?status=&natureza=&tipoEspaco=&grandePorte=`).
- Ordenação em ciclo (chave → direção → nenhuma → …).
- Coluna fixa na rolagem horizontal (`tabela__celula--fixa`, sticky),
  seta de ordenação.
- Linha de rascunho (`useRascunhoTabela`, `utils/rascunho`) para editar o evento
  sem sair da tabela.
- Indicadores por linha: "inicia em outro mês", "continua em …", N datas, conflito,
  achado nas observações.
- Modo **maximizado** (`.cartao--maximizado`): rolagem da tabela preenche a área útil.
- Seleção institucional (`useSelecaoEventos`): coluna de checkbox com seleção
  por página; os ids ficam em um `Set` imutável e sobrevivem à paginação e aos
  filtros. Atalhos marcam os AUTORIZADOS do filtro ou de sex–dom e permitem
  remover não autorizados em um clique.
- Exportação (`useExportacaoEventos`): planilha oficial da SEMSC em
  `utils/exportarAgendaExcel.ts` (13 colunas, `exceljs` carregado por
  `import()` só no clique), impressão A4 paisagem sem a interface
  (`ExportacaoImpressao` + `@media print`) e resumo para despacho. As duas
  saídas oficiais abrem com o cabeçalho institucional (brasão em
  `public/brasao-maceio.svg`/`.png` + SEMSC/DCS/CGCAP/GALEPS); no Excel ele
  ocupa as linhas 1–4 e é repetido junto com as colunas via `printTitlesRow`.
  Cada exportação registra `EXPORTAR_AGENDA_<FORMATO>` em `auditoria_acesso`
  (best-effort, LGPD).

### 6.4 Dashboard e mapa coroplético

- Composable `useDashboard` + `services/dashboard` → RPC `dashboard_agregados`.
- Cartões: próximos 7 dias, mês corrente (contagem por status).
- Mapa por bairro (`MapaCoropletico` + `useMapaCoropletico` + `utils/escalaMapa`):
  contagens por bairro via RPC, escala relativa (verde → vermelho), polígonos
  selecionáveis, indicador de bairro sem polígono no catálogo
  (`catalogoSemPoligono`). O GeoJSON dos bairros é local
  (`src/assets/geo/bairros.json`).
- Filtros: ano, mês (ou "todos"), status, natureza, bairros selecionados.
- Modo **maximizado**: o canvas do mapa usa a altura disponível
  (`invalidateSize` via ResizeObserver do Leaflet).

### 6.5 Kanban de conflitos

- Composable `useKanban` + `utils/kanban` + RPC `detectar_conflitos`.
- Conceitos: grupos (conflitos) agrupados por **local**; raia por status; raia
  "Resolvida" como snapshot da sessão.
- Detecção por ano/mês via cache (`cacheConflitos`), invalidada em mudanças de
  status, datas, horário ou endereço.
- Movimentação de card: arrastar entre colunas ou ação direta; destino
  `AUTORIZADO` pede confirmação; mover para `INDEFERIDO`/`DESISTENTE` pede
  observação; sair de `AUTORIZADO` oferece **lote** (indeferir os pendentes que
  conflitam com o autorizado).
- Bloqueio de autorização: o banco levanta exceção citando o impeditivo se a
  ocupação se sobrepõe a outro `AUTORIZADO` no mesmo local (RF-G3).
- Foco por grupo via URL (`?grupo=<raiaId>`), usado pelo indicador da grade.
- Histórico de status (`historico_status`).

### 6.6 Importação CSV

- Telas em `components/importacao/*` + composables filhos de `useImportacao`.
- Fluxo de etapas: `ARQUIVO → PREVIA → GRAVANDO → RESULTADO`.
- Etapa `GRAVANDO` reporta progresso (`gravadas`/`total`).

### 6.7 Modais de detalhe e edição

- Composables: `useModal` (foco preso, Esc, clique no fundo, rolagem bloqueada,
  foco devolvido ao fechar), `useModalDia`, `useEdicaoEventos`, `useDetalheEvento`,
  `useFormularioEvento`, `useRascunhoFormulario` etc.
- Modais empilhados: detalhe (nível 1) e edição/formulário (nível 2).
- Ao salvar: invalida cache de eventos/conflitos e recarrega; mensagens com
  destino de mês quando o evento criado/editado está em outro mês.

### 6.8 Área administrativa

Rota `/admin`, restrita a `ADMIN` (`requerAdmin` no guard, botão
"Administração" na barra superior, visível só para admin). A aba ativa é
sincronizada na URL (`?aba=`). Componentes burros em `components/admin/`;
toda a lógica em `composables/admin/`; dados em `services/admin.ts`. Erros de
RLS e duplicidade chegam traduzidos para pt-BR; erros de banco com prefixo
(`IMPEDIMENTO|…`) são traduzidos por `traduzirErroImpedimento` dentro de
`traduzirErroBanco`.

Abas:

- **Importação** — atalho para `/importacao` e registro das últimas cargas
  (arquivo, data, quem importou — e-mail via `perfis` —, lidas/importadas/
  rejeitadas; RF-0.7).
- **Bairros** — criar bairro (nome imutável após criação: alimenta a chave e o
  vínculo com o GeoJSON) e gerir apelidos (grafias reconhecidas na importação
  e na edição). Bairros criados pela tela nascem sem polígono (marcados
  "sem polígono"); o vínculo com o mapa é feito no catálogo por quem tiver
  acesso ao banco.
- **Naturezas** — criar, renomear inline e ativar/inativar (sem exclusão:
  eventos gravados mantêm a natureza).
- **Tipos de espaço** — editar nome e palavras-chave de cada tipo. Ao salvar,
  o banco reclassifica os eventos existentes (`reclassificar_tipo_espaco`,
  seção 6.3 da spec) e devolve quantos mudaram. Relatório "prefixos
  classificados como OUTROS" (`prefixos_outros`, seção 6.3 da spec) mostra
  onde o catálogo está falhando.
- **Exceções de local** — grafias que a normalização não une
  (`chave_origem` → `chave_destino`); só quando a regra automática falha.
- **Abreviações** — expansão de logradouro (AV → AVENIDA…), usada na
  derivação de Local.
- **Impedimentos** (marco 8, adiantado do roadmap da spec) — bloqueios de
  criar/editar eventos em um local por um período (obra, determinação
  superior). O bloqueio é aplicado pelo banco (`verificar_impedimento`,
  espelhando `verificar_autorizacao_conflitante` da migração 0007): ao
  gravar/editar um evento cuja ocupação toca um impedimento ativo no mesmo
  local, a transação falha com `IMPEDIMENTO|motivo|início|fim`; a entrada em
  `AUTORIZADO` (kanban) também é recusada. A carga histórica de CSV não é
  refeita (a importação pula o bloqueio via GUC). O formulário mostra a
  prévia do `local_chave` (mesma regra dos eventos). Integração do
  impedimento com o kanban (como mais um tipo de conflito) fica para a fase 2,
  conforme a spec. Desativar (`ativo=false`) suspende o bloqueio sem perder o
  histórico.
- **Usuários** — papel `EQUIPE`/`ADMIN`; o próprio usuário logado não pode
  ser promovido/rebaixado por esta tela (evita perda acidental de acesso;
  mudança do próprio papel só via Supabase).

---

## 7. Fluxos de dados e sincronização

### 7.1 Cache por ano/mês (RF-1.6)

- A fonte de dados do calendário/tabela/kanban/modal do dia é um cache Pinia por
  chave `AAAA-MM` com estados `CARREGANDO | PRONTO | ERRO`.
- Deduplicação de chamadas simultâneas via mapa `emAndamento`.
- `invalidar()` (usado após importação/edição em geral) e `invalidarMes()`.
- O cache é compartilhado: mudança em um mês afeta todos os consumidores.

### 7.2 Conflitos (RF-4.8/4.9)

- Detecção via RPC `detectar_conflitos(ano, mes)` → grupos de conflito.
- Cache próprio (`cacheConflitos`) com contagem de geração (anti-stale).
- Indicadores na grade/tabela/leituras informativas; o fluxo decisório é no kanban.

### 7.3 Busca (seção 8.3 da spec)

- Escopo `TODOS`: `buscarEmTodos(termos)` com `ilike` sobre `busca_texto`
  (normalizado, trigram); termos combinam por AND; limite de 1000 resultados.
- Escopo `MES`: busca em memória sobre o cache, com destaque nas observações.

### 7.4 Atualizações

- Criação/edição/exclusão gravam apenas campos informados; os triggers recalculam
  os derivados (ocorrências, ocupações, local, tipo de espaço, grande porte, busca).
- Mudança de status grava histórico e libera/restringe a autorização.

---

## 8. Qualidade, testes e processo

### 8.1 Testes unitários (Vitest)

- Cobertura por utilitário: `src/utils/*.test.ts` (datas, csv, normalização,
  kanban, rascunho, tabela, calendário, escalaMapa, validação de evento…).
- Serviços: `src/services/importacao.test.ts`.
- Gate: `npx vitest run` (199 testes no estado atual). Os specs do Playwright
  ficam fora do Vitest (`test.exclude` em `vite.config.ts`).

### 8.2 E2E (Playwright)

- `e2e/login.spec.ts` e `e2e/autenticado.spec.ts`.
- Cenários atuais: redirecionamento de visitante, credenciais inválidas,
  redirecionamento de `/admin` para `/login` para visitante,
  carregamento do dashboard, navegação entre visões, indicador de bairro sem
  polígono, **altura fixa do calendário (mês de 5 × 6 linhas)**, **maximizar/
  restaurar** (calendário, tabela e mapa via botão e Esc).
- Testes autenticados só rodam com `E2E_EMAIL`/`E2E_PASSWORD`; no CI, os testes
  autenticados são pulados.

### 8.3 Checklist de qualidade no projeto

- Type-check (`vue-tsc -b`) + ESLint `--max-warnings=0` + build + orçamento de
  bundle (`npm run test:bundle`, orçamento atual ≈ 100,6 KB gzip na entry;
  AdminView ≈ 10,2 KB gzip, limite 45 KB) no gate.

---

## 9. Deploy e infraestrutura

- Build estático no Vercel (SPA). `vercel.json` define headers de segurança para
  todas as rotas (`Content-Security-Policy`, `Strict-Transport-Security`,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) e
  cache imutável de 1 ano para `/assets/*`.
- A CSP permite conexões apenas ao domínio do Supabase (`*.supabase.co`,
  incluindo WebSocket) e imagens self/data + tiles do mapa.
- Variáveis de ambiente: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
  (arquivo `.env.local` local; `.env.example` versionado).
- Banco: Supabase (Postgres). Migrations aplicadas via CLI
  (`npx supabase db query --remote --yes -f <arquivo>.sql`). O banco remoto é
  **produção**.
- Mapa: Leaflet; polígonos dos bairros via GeoJSON local
  (`src/assets/geo/bairros.json`).

---

## 10. Glossário rápido

| Símbolo | Significado |
|---|---|
| `RF-x.y` | Requisito funcional do projeto (RF = funcional; RT = requisito técnico) |
| `SEMSC` | Secretaria Municipal de Segurança Cidadã de Maceió |
| `Ocorrência` | Um dia (data) em que o evento acontece, com horário (seção 6.6 da spec) |
| `Ocupação` | Intervalo de tempo em que o local está em uso (bloco: montagem → evento → desmontagem) |
| `Bloco` | Bloco de datas do campo "Datas" (UNICA ou INTERVALO) |
| `Conflito` | Sobreposição de ocupação no mesmo local no mesmo período |
| `Autorização` | Transição para status `AUTORIZADO`; pode ser bloqueada por conflito pré-existente |
| `Impedimento` | Marco 8: bloqueio de eventos em um local por um período (obra, determinação superior); aplicado no banco na gravação/edição e na entrada em `AUTORIZADO` |
| `Exclusão lógica` | `excluido_em`/`excluido_por`: linha permanece no banco, invisível às leituras |
| `GUC` | Variável de sessão do Postgres usada para passar a observação da decisão de status à trigger |

---

## 11. Referências

| Recurso | Caminho |
|---|---|
| README (stack oficial, comandos, marcos) | `README.md` |
| Este documento | `docs/arquitetura.md` |
| Migrations do banco | `supabase/migrations/0001_*.sql` … `0011_*.sql` |
| Snippets de seed (dados fictícios) | `supabase/snippets/` |
| Regra ".vue burros" | `eslint-rules/vue-no-logic.mjs` |
| Orçamento de bundle | `scripts/verificar-bundle.mjs` (`npm run test:bundle`) |
| GeoJSON dos bairros | `src/assets/geo/bairros.json` |
| E2E Playwright | `e2e/login.spec.ts`, `e2e/autenticado.spec.ts` |
| Scripts de QA E2E | `scripts/qa-e2e-criar.sql`, `scripts/qa-e2e-remover.sql` |
| Tipos centrais | `src/types/` (`evento.ts`, `conflito.ts`, `calendario.ts`, `kanban.ts`, `dashboard.ts`, `catalogo.ts`, `tempo.ts`, `formulario.ts`) |

---

*Documento mantido junto ao código. Sem credenciais, chaves ou dados sensíveis
devem figurar neste arquivo.*
