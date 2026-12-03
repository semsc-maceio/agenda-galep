# ROPA — cenário Cloud (Vercel + Supabase)

## Identificação e escopo

Este Registro das Operações de Tratamento (ROPA) é mantido para a Agenda de Eventos SEMSC. Controlador: Município de Maceió, por intermédio da Secretaria Municipal de Segurança Cidadã (SEMSC). O tratamento apoia a instrução, organização e acompanhamento administrativo de eventos. O encarregado, canal institucional e ato de designação devem ser inseridos pela SEMSC: não constam no repositório.

No cenário descrito, Vercel Inc. hospeda o front-end e Supabase Inc. opera os serviços de plataforma de dados; a localização `AWS us-east-1` é premissa deste cenário de implantação, a ser confirmada no contrato/configuração efetiva antes do início de produção. Esses agentes somente podem atuar sob instruções documentadas do Controlador e instrumento contratual/DPA aplicável.

## Operações registradas

**Titulares.** Requerentes ou responsáveis por eventos, servidores/colaboradores usuários e, indiretamente, pessoas identificáveis em processos administrativos quando o campo respectivo for utilizado.

**Dados e fontes.** Eventos armazenam nome do responsável, número de processo, informações de evento/local/data/horário, público estimado e observações. Perfis armazenam e-mail institucional, papel e identificador. Histórico/auditoria armazenam identificador de usuário, e-mails revelados em RPC controlada, ação e data. A fonte é o lançamento manual ou CSV institucional por servidor autorizado.

**Finalidades e operações.** Cadastrar, consultar, editar, importar, detectar sobreposição/impedimento, decidir status, planejar recursos, produzir exportação institucional e assegurar rastreabilidade. Operações: coleta, classificação, armazenamento, consulta, alteração, exportação, auditoria e exclusão lógica de eventos.

**Bases legais.** Administração pública: LGPD, art. 7º, III, e arts. 23 a 30, para execução de políticas públicas/competências administrativas, observados finalidade, necessidade, transparência e segurança; quando pertinente ao processo, exercício regular de direitos administrativos (art. 7º, VI). Não usar consentimento como base padrão desta atividade pública.

**Destinatários e compartilhamento.** Usuários autenticados, com controles RLS. Exportações semanais podem ser encaminhadas a órgãos municipais/estaduais somente quando houver finalidade administrativa, destinatário definido, mínima quantidade de dados e registro de envio pela SEMSC. O repositório não implementa integração automática nem define destinatários.

## Segurança e ciclo de vida

O esquema aplica RLS, JWT, restrição de RPC a `authenticated`, verificações `e_admin()`, TLS no transporte, triggers de sanitização, exclusão lógica de evento e auditoria de detalhe/exportação. A Vercel aplica CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, política de permissões e referrer policy. Esses controles não substituem gestão de acesso, backup, resposta a incidentes ou contrato com operadores.

`desfazer_ate` de importações recebe sete dias, mas não é prazo de retenção nem rotina de descarte. Eventos excluídos são lógicos e auditoria/histórico permanecem. O repositório não fixa tabela de temporalidade, retenção ou descarte definitivo. A SEMSC deve aprovar, vincular à tabela de temporalidade/arquivo público aplicável e registrar nesta seção: prazo de eventos/processos, histórico, auditoria, backup e método de eliminação/anonimização. Até essa definição, é vedado inferir que o sistema elimina dados ao fim de sete dias.

## Transferência internacional e revisão

O cenário pode envolver transferência internacional e acesso remoto por operadores da nuvem. Antes de ativá-lo, o Controlador deve avaliar os arts. 33 a 36 da LGPD, registrar mecanismo/salvaguarda contratual, suboperadores, região real e canal de atendimento. Revisar este ROPA antes de mudança de fornecedor, região, categorias de dado, nova integração ou incidente relevante e, no mínimo, anualmente.
