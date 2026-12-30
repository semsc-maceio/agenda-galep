# Fluxos funcionais e operação

## Importação CSV

O administrador seleciona arquivo de até 25 MB e 50.000 linhas. O leitor tenta UTF-8 e cp1252, detecta separador, interpreta CSV RFC 4180, reconhece/mapeia cabeçalhos e apresenta prévia antes de qualquer escrita. Naturezas desconhecidas podem ser associadas, criadas ou deixadas pendentes; bairros podem ser associados, gravando o valor como apelido, ou mantidos como desconhecidos.

Na confirmação, novas naturezas e apelidos são persistidos, a validação é repetida, e registros válidos são enviados à RPC em lotes de 500. A RPC isola falha por linha; o resultado pode gerar CSV de rejeitadas no formato de entrada com coluna `MOTIVO`. `importacoes.desfazer_ate` recebe sete dias, mas o código atual não fornece ação/RPC de desfazer: a janela é metadado de registro, não mecanismo automático.

## Cadastro, prévias e Kanban

O formulário calcula intervalos locais e consulta, antes de salvar, conflitos por bairro, grafias de local parecidas e impedimentos por endereço. O primeiro é aviso; o segundo pede conferência humana; impedimento é aviso antecipado de bloqueio do banco. Ao salvar, triggers recalculam a ocupação e aplicam a regra real.

No Kanban, grupos encadeados são classificados como `CRITICO` (dois ou mais autorizados), `ATENCAO` (um autorizado) ou `COTACAO_MULTIPLA` (nenhum autorizado). Mover para `AUTORIZADO` pode falhar se existir autorização sobreposta no mesmo local ou impedimento ativo. A decisão opcional é registrada no histórico de status, não no campo de observações do evento.

## Dashboard e mapa

O dashboard chama somente `dashboard_agregados`, que devolve contagens e indicadores, não eventos individualizados. O GeoJSON é carregado sob demanda de `/geo/bairros.json`, com os polígonos locais versionados. O mapa usa Leaflet, escala relativa às contagens do filtro, hover, seleção e indicador de eventos sem bairro. Com "Apenas interdição de via", o mapa carrega `/geo/vias/<bairro>.json` e usa `/geo/vias/index.json` (chave da via → bairros) para completar trajetos de corrida que passam por bairros não listados no evento; somente as vias interditadas são desenhadas, em violeta, e os bairros ficam apenas com o contorno (sem preenchimento).

A camada base primária é OpenStreetMap e a contingência automática é CARTO Positron quando a função de fallback detectar falha de tiles. A CSP de produção permite somente `tile.openstreetmap.org` e `basemaps.cartocdn.com`/subdomínios para imagens; alteração de provedor de tiles exige alterar também `vercel.json`.

## Exportação institucional

A tabela mantém seleção por checkbox mesmo entre páginas e filtros. Há atalhos para autorizados do filtro e para autorizados com ocorrência de sexta a domingo; itens não autorizados são identificados e podem ser removidos da seleção. A exportação Excel carrega `exceljs` dinamicamente e gera `.xlsx` com cabeçalho institucional (brasão de Maceió, SEMSC, DCS, CGCAP e GALEPS) e 13 colunas, nesta ordem: Nº PROCESSO, SOLICITAÇÃO, NOME DO EVENTO, RESPONSAVEL, ENDEREÇO, BAIRRO, MONTAGEM, DATA, HORARIO, DESMONTAGEM, PÚBLICO ESTIMADO, NATUREZA e STATUS. A impressão abre visão própria A4 em paisagem, com cabeçalho repetido; há também resumo copiável.

Antes de exportar, os eventos selecionados podem ser recarregados por ID. Cada detalhe visualizado e cada exportação gravada pelo serviço de auditoria insere uma linha em `auditoria_acesso` com evento, usuário e ação. Esse registro depende de sessão e é consultável apenas por ADMIN/SUDO.
