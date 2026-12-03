# ROPA — cenário Self-Hosted On-Premise

## Identificação

Controlador: Município de Maceió, por intermédio da SEMSC. A operação é a Agenda de Eventos SEMSC em servidor da SEMSC ou datacenter municipal, em território nacional. A equipe municipal de TI atua como operação interna sob instruções do Controlador; a qualificação formal de agente de tratamento deve ser definida pelo Município. Não há Vercel ou Supabase Cloud como operadores externos neste cenário.

## Tratamentos

Titulares: requerentes/responsáveis por eventos e servidores/colaboradores usuários. Dados: nome do responsável, número de processo, local, datas/horários, natureza, público, status, observações, e-mail institucional, papel, autoria e auditoria. Fontes: lançamentos manuais e CSV institucional. Finalidades: instrução/gestão de agenda, prevenção de conflitos, operação administrativa, exportação institucional e rastreabilidade.

Base legal: LGPD, art. 7º, III e arts. 23 a 30; quando cabível, art. 7º, VI. O uso compartilhado com outros órgãos somente ocorre por necessidade administrativa, finalidade específica e minimização, usualmente por exportação autorizada. Não há transferência internacional inerente a esta topologia, desde que banco, proxy, backup, logs e suporte permaneçam em infraestrutura municipal nacional.

## Medidas e retenção

Controles implementados no sistema: RLS, JWT, perfis, restrições de RPC, triggers, sanitização, TLS configurável no proxy, CSP do front quando equivalente e auditoria. Controles locais obrigatórios: controle de acesso físico, inventário, segregação administrativa, firewall, backup cifrado, gestão de patches e logs.

O código não estipula prazo de guarda. Sete dias em `importacoes.desfazer_ate` é metadado de reversão e não retenção. Eventos usam exclusão lógica; histórico e auditoria não são descarte automático. A SEMSC deve definir tabela de temporalidade, retenção de backups e eliminação segura/anonimização, documentá-las e revisar este registro anualmente ou após mudança relevante.
