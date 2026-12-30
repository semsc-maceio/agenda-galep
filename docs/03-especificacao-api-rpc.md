# Especificação de API e RPC

## Convenções HTTP

As operações de tabela usam PostgREST sob `/rest/v1/<tabela>`; autenticação usa os endpoints Supabase Auth configurados pelo SDK. Toda chamada autenticada deve enviar `apikey: <chave publicável>` e `Authorization: Bearer <jwt>`. Para RPC: `POST /rest/v1/rpc/<nome>`, `Content-Type: application/json`, os mesmos headers e corpo JSON com os nomes SQL abaixo. `anon` não recebe `EXECUTE` nas RPCs de negócio; `authenticated` recebe as explicitamente concedidas. `SECURITY DEFINER` não dispensa a verificação interna de `auth.uid()` ou `e_admin()`.

## RPCs expostas ao papel authenticated

Cada subtítulo desta seção corresponde a `POST /rest/v1/rpc/<nome>`. Campos
sem `default` são obrigatórios; `null` é permitido somente onde explicitado.
PostgREST serializa `uuid` como string, `timestamptz` como string ISO 8601 e
arrays SQL como arrays JSON.

### `conflitos_previstos`

Assinatura final: `conflitos_previstos(p_bairro text, p_periodos text[], p_ignorar uuid default null)`. Entrada: `{"p_bairro":"CENTRO","p_periodos":["[2026-12-04 08:00-03,2026-12-04 12:00-03)"],"p_ignorar":null}`. Saída é uma lista de objetos `evento_id`, `numero_processo`, `nome_evento`, `status`, `inicio`, `fim`. Compara ocupações sobrepostas no mesmo bairro; não bloqueia a gravação.

### `locais_parecidos_previstos`

`locais_parecidos_previstos(p_endereco text, p_periodos text[], p_ignorar uuid default null)`. A entrada troca somente o bairro pelo endereço. A saída acrescenta `endereco` à forma de `conflitos_previstos`. É aviso de chaves diferentes com conjuntos de tokens contidos; não é conflito exato.

### `impedimentos_previstos`

`impedimentos_previstos(p_endereco text, p_periodos text[])`. Exemplo: `{"p_endereco":"RUA EXEMPLO, 10","p_periodos":["[2026-12-04 08:00-03,2026-12-04 12:00-03)"]}`. Retorna lista de `motivo`, `inicio`, `fim` de impedimentos ativos com sobreposição. É prévia; o trigger continua vinculante.

### `detectar_conflitos`

`detectar_conflitos(p_ano int, p_mes int)`. Exemplo: `{"p_ano":2026,"p_mes":12}`. Retorna array JSON de grupos com `chaveLocal`, `localExibivel`, `bairroTexto`, `tipo`, `janelaInicio`, `janelaFim` e `eventos`; cada evento contém dados resumidos e `blocos` com intervalo e envelope de sobreposição. Não grava estado.

### `mudar_status_evento`

`mudar_status_evento(p_evento uuid, p_novo status_evento, p_observacao text default null)`. Exemplo: `{"p_evento":"uuid","p_novo":"AUTORIZADO","p_observacao":"Decisão registrada"}`. Retorna o UUID atualizado. Requer sessão e `pode_escrever()` (recusa `LEITURA`), ignora eventos excluídos, grava observação no histórico e deixa os triggers de impedimento e autorização bloquearem a transição quando aplicável.

### `importar_lote_eventos`

`importar_lote_eventos(p_linhas jsonb)`. Exemplo: `{"p_linhas":[{"numero_processo":"PROC-1","solicitacao":"2026-11-01","nome_evento":"EVENTO","responsavel":"RESPONSÁVEL","endereco":"RUA X, 1","bairro_texto":"CENTRO","datas_texto":"04/12/2026","horario_texto":"08:00 ÀS 12:00","natureza_id":"uuid","status":"PENDENTE"}]}`. Cada objeto usa colunas graváveis de `eventos`; retorna `[{"indice":0,"erro":"..."}]` apenas para linhas rejeitadas. Só ADMIN/SUDO. A carga permite conflito pré-existente entre autorizações, mas não ignora impedimento ativo.

### `dashboard_agregados`

`dashboard_agregados(p_ano int default null, p_mes int default null, p_bairros text[] default null, p_status status_evento default null, p_natureza uuid default null, p_apenas_interdicao boolean default false)`. Exemplo: `{"p_ano":2026,"p_mes":12,"p_bairros":["CENTRO"],"p_status":null,"p_natureza":null,"p_apenas_interdicao":true}`. Retorna somente agregados: `geradoEm`, `hoje`, `proximos7Dias`, `noMes`, `kpis`, `tiposEspaco`, `topLocais`, `mapa`, `catalogoSemPoligono` e `filtro`; não devolve linhas de eventos. Em `mapa`, cada bairro traz `interdicoes` e `locaisInterditados` lista todas as vias dos trajetos com interdição no recorte. Mês deve estar entre 1 e 12 e ano entre 1900 e 2200.

### Administração e auditoria

`reclassificar_tipo_espaco()` retorna inteiro de eventos alterados; `prefixos_outros(p_limite int default 15)` retorna `prefixo, quantidade` e limita de 1 a 100; ambos verificam `e_admin()` (`ADMIN` ou `SUDO`). `autoria_evento(p_evento uuid)` retorna e-mails e datas de criação/última atualização. `historico_evento(p_evento uuid)` retorna transições, e-mail e observação somente para ADMIN/SUDO ou próprio autor da alteração. `listar_usuarios_admin()` retorna `id, email, papel, nome_completo, cpf, identificador_doc, criado_em` somente para `e_admin()`, mascara `SUDO` como `ADMIN` para atores que não são `SUDO` e substitui a leitura direta de `perfis` na área administrativa. `atualizar_meu_perfil(p_nome_completo text, p_cpf text)` exige `pode_escrever()`. Todas usam `SECURITY DEFINER`; requerem authenticated, e as administrativas também exigem `e_admin()` (`ADMIN` ou `SUDO`) internamente. A restrição de papéis é feita por trigger em `perfis`: somente `SUDO` altera `EQUIPE`/`ADMIN`/`LEITURA`; `ADMIN`/`EQUIPE` não alteram papéis e `SUDO` não é atribuído pela aplicação.

`e_admin()` retorna boolean e é função interna usada pelas policies, não um endpoint de negócio documentado para consumo cliente. Funções de trigger e auxiliares não são API pública.

## Contratos de saída e funções internas

`reclassificar_tipo_espaco` recebe `{}` e responde um número inteiro. Exemplo:
`7`. `prefixos_outros` aceita `{"p_limite":15}` e responde
`[{"prefixo":"RUA","quantidade":12}]`. `autoria_evento` aceita
`{"p_evento":"uuid"}` e responde no máximo uma linha com
`criado_por_email`, `criado_em`, `atualizado_por_email`, `atualizado_em`.
`historico_evento` recebe o mesmo formato e responde linhas com `id`,
`evento_id`, `anterior`, `novo`, `por`, `por_email`, `em`, `observacao`; esta
última pode ser `null` pela regra de minimização.

As seguintes funções existem no schema, mas são auxiliares ou acionadas por
trigger, não contratos HTTP para a SPA: `normalizar_texto`,
`chave_comparacao`, `normalizar_local`, `chave_local`,
`derivar_tipo_espaco`, `expandir_datas`, `ler_data_brasil`, `ler_hora`,
`ler_horarios`, `strip_html`, `criar_perfil_ao_cadastrar`,
`derivar_chave_catalogo`, `sanitizar_texto_evento`, `recalcular_evento`,
`atualizar_primeira_data`, `registrar_historico_status`,
`verificar_autorizacao_conflitante`, `recalcular_impedimento`,
`verificar_impedimento` e `recalcular_chaves_por_excecao`. Suas permissões de
execução foram revogadas de `anon`/`PUBLIC` quando aplicável; a execução por
trigger não depende de uma chamada REST.

## Erros semânticos e tradução no cliente

`traduzirErroBanco` mapeia: `AUTORIZACAO_BLOQUEADA|processo|nome` para bloqueio amigável; duplicidade de processo; `DATA_AUSENTE`, `HORARIO_AUSENTE`, `DATA_INVALIDA`, `INTERVALO_INVALIDO`, `INTERVALO_LONGO`, `HORARIO_IGUAL`, `HORARIO_DUPLICADO`, `HORARIO_INVALIDO`, `MONTAGEM_INVALIDA` e `DESMONTAGEM_INVALIDA`. `IMPEDIMENTO|motivo|início|fim` é convertido em erro tipado por `traduzirErroImpedimento`. `IMPEDIMENTO_ENDERECO`, `SESSAO_AUSENTE`, `EVENTO_INEXISTENTE`, `IMPORTACAO_SEM_PERMISSAO`, `PERFIL_SOMENTE_LEITURA`, `MÊS_INVÁLIDO`, `ANO_INVÁLIDO` e as mensagens de ADMIN podem chegar sem tradução específica e devem ser exibidos/tratados pelo contexto administrativo. Na importação, o banco reduz erros por linha a mensagens administrativas seguras.

Os códigos levantados pelo banco incluem ainda as mensagens de autorização de
administração em `reclassificar_tipo_espaco` e `prefixos_outros`. A importação
normaliza falhas por linha para: local impedido, local já autorizado no mesmo
período, processo duplicado, referência inválida ou mensagem administrativa
genérica. O cliente não deve depender de mensagens internas de PostgreSQL.
