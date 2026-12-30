# Manual do usuário SEMSC

## Perfis

`EQUIPE` consulta e trabalha com eventos, conforme RLS. `ADMIN` também acessa Importação e Administração: bairros, naturezas, tipos de espaço, exceções de local, abreviações, impedimentos, usuários e histórico de importações. `LEITURA` apenas consulta as visões: não cria, edita, exclui ou movimenta eventos, não altera os próprios dados, não acessa Importação/Administração e não exporta agenda nem documentos. `SUDO` tem todos os privilégios de `ADMIN` e é o único perfil que pode alterar papéis; para os demais usuários ele aparece como `ADMIN` na listagem de usuários.

## Consulta e cadastro

Use Calendário para navegar por dias, abrir detalhes e alternar entre Todos os eventos, Capelinha, Shows, Corridas, Eventos Orla, Carnaval e São João; Tabela para pesquisar/filtrar e abrir detalhes; e Dashboard para indicadores e mapa por bairro. Nos dashboards, informe as duas datas para analisar um período específico; o intervalo substitui o recorte de ano/mês, mas combina com os demais filtros. Se deixar as datas vazias, os seletores de ano e mês continuam valendo. Na Tabela, informe início e fim para filtrar ocorrências em qualquer período, inclusive entre meses; deixe as datas vazias para manter o escopo mensal ou “Todos”. Para criar ou editar, informe os campos administrativos, datas e horários no formato solicitado. O sistema valida datas, horários, montagem/desmontagem e normaliza dados ao gravar. Excluir pela interface é exclusão lógica: o evento deixa as visões, mas preserva trilha.

Para exportar ou criar/editar eventos é necessário perfil `EQUIPE`/`ADMIN`/`SUDO`; o perfil `LEITURA` vê os controles de escrita e exportação ocultos. Antes de salvar, analise três avisos: conflito previsto no bairro, grafia de local parecida e impedimento. Aviso de local parecido exige conferência do responsável; impedimento ativo bloqueia o salvamento/autorizar quando há sobreposição.

## Kanban

Abra o mês no Kanban e priorize `CRITICO`, depois `ATENCAO`; `COTACAO_MULTIPLA` informa concorrência ainda sem autorizado. Registre observação objetiva ao mudar status. Se a autorização falhar, não force o fluxo: confira o evento já autorizado ou o impedimento indicado e decida administrativamente.

## Importação e catálogos (ADMIN/SUDO)

Envie CSV, revise mapeamento e prévia, resolva natureza/bairro desconhecidos e só então confirme. Baixe o CSV de rejeitadas quando houver falha. O registro mostra prazo de desfazer de sete dias; como a versão atual não oferece botão de desfazer, solicite procedimento administrativo/técnico antes de qualquer reversão.

Mantenha os catálogos com nomes consistentes. Altere tipos de espaço com cuidado: ao salvar, os eventos existentes são reclassificados. Cadastre exceção de local apenas após verificar a equivalência real, pois ela recalcula as chaves existentes. Cadastre impedimento com endereço, motivo e período corretos; ele bloqueia eventos sobrepostos.

## Exportação oficial de sexta-feira

Na Tabela, marque eventos ou use “autorizados do filtro”/“autorizados de sexta a domingo”. No modal de exportação, deixe as datas vazias para exportar a seleção atual ou informe o início e o fim do período para incluir todos os processos e status, sem considerar filtros da tabela. Revise o alerta para itens não autorizados e mantenha apenas autorizados quando a pauta exigir na exportação da seleção. Escolha Excel para `.xlsx` institucional, impressão/PDF para A4 paisagem ou resumo copiável. Trate o arquivo como documento de trabalho institucional: não encaminhe dados pessoais fora da finalidade administrativa. A exportação deixa trilha de auditoria.
