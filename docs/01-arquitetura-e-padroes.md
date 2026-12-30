# Arquitetura e padrões

## Visão geral

A Agenda de Eventos SEMSC é uma SPA Vue 3 para gestão administrativa de eventos públicos: consulta em calendário/tabela, cadastro e edição, importação CSV, análise de conflitos, dashboard por bairro e exportação institucional. O front-end não possui servidor próprio: comunica-se por HTTPS com Supabase Auth e PostgREST/RPC; o PostgreSQL é a fonte da verdade para campos derivados, validações e decisões de bloqueio.

## Topologias suportadas

**Nuvem gerenciada.** O build estático do Vite é publicado na Vercel e a SPA usa `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` para acessar Supabase Cloud. A chave é publicável; a proteção de dados depende das políticas RLS e de `EXECUTE` limitado às RPCs.

**Auto-hospedada.** O mesmo build estático pode ser servido por Nginx/Caddy e apontado a uma instalação Supabase ou a PostgREST + PostgreSQL compatível com o esquema. A compatibilidade exige JWT aceito por PostgREST e funções `auth.uid()` utilizadas pelas policies e triggers. Detalhes operacionais estão em [05-guia-implantacao-e-infraestrutura.md](05-guia-implantacao-e-infraestrutura.md).

```text
Browser
  Views/Componentes -> Composables -> Stores Pinia -> Services -> supabase-js
                                                          | Auth / PostgREST / RPC
                                                          v
                                             PostgreSQL + RLS + triggers
```

## Camadas do front-end

- `src/views/`: rotas Login, Calendário, Tabela, Kanban, Dashboard, Importação e Administração.
- `src/components/`: apresentação por domínio; não contém regra de negócio.
- `src/composables/`: estado, chamadas assíncronas, validação de interação e orquestração. Há composables administrativos em `src/composables/admin/`.
- `src/stores/`: sessão/papel (`auth`), cache mensal de eventos e cache de conflitos com proteção contra resposta obsoleta.
- `src/services/`: acesso a tabelas e RPCs, além da conversão entre contratos do banco e tipos da aplicação.
- `src/utils/`: datas em `America/Maceio`, CSV, normalização, validação, conflitos, mapa e exportação.

As rotas protegidas exigem sessão; `/importacao` e `/admin` exigem `ADMIN` ou `SUDO` (o `e_admin()` do banco e a flag `eAdmin` do front incluem o superusuário). O perfil `LEITURA` é somente consulta: o auth store expõe `podeEscrever`, os composables bloqueiam criação, edição, movimentação, rascunho, perfil e exportação, e o banco repete a regra com `pode_escrever()` nas policies/RPCs. O papel real `SUDO` é exibido apenas para o próprio `SUDO`; para os demais, a RPC `listar_usuarios_admin()` devolve `ADMIN`. O redirecionamento é aplicado pela guarda do Vue Router.

## Regra “Vue burro”

`eslint-rules/vue-no-logic.mjs` aplica que um `<script setup>` pode conter imports, macros de props/emits e uma única chamada raiz a um composable `use*`. Estado reativo, condicionais, funções e chamadas de dados devem estar no composable pareado. A regra admite exceções apenas configuradas no ESLint e o lint é executado com `--max-warnings=0`.

## Dados, derivação e confiança

O navegador envia apenas campos editáveis de evento. Triggers calculam normalização, bairro, chave de local, tipo de espaço, grande porte, busca, ocorrências, ocupações, autoria e histórico. Consequentemente, a interface não deve escrever diretamente em `evento_ocorrencias` nem `evento_ocupacoes`; após a migração `0014` não há policy de escrita direta nelas.

## Qualidade e orçamento

Os comandos declarados em `package.json` são:

- `npm test`: Vitest.
- `npm run typecheck`: `vue-tsc -b`.
- `npm run lint`: ESLint sem avisos.
- `npm run build`: typecheck e Vite.
- `npm run test:bundle`: valida os limites gzip pós-build definidos por `scripts/verificar-bundle.mjs`: entrada até 120 KB, `DashboardView` até 60 KB e `AdminView` até 45 KB.
- `npm run test:e2e`: Playwright. O servidor de desenvolvimento usa a porta 5199; testes autenticados requerem `E2E_EMAIL` e `E2E_PASSWORD` e, sem elas, são ignorados.

Checklist de entrega: executar testes unitários, typecheck, lint, build, orçamento e, quando houver usuário QA descartável, E2E autenticado. Verificar também que alterações de esquema estejam cobertas por migration e que qualquer dado exposto passe por RLS/RPC apropriada.
