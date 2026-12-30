# Banco de dados e regras de negócio

## Tipos e tabelas

Enums: `status_evento` (`PENDENTE`, `AUTORIZADO`, `INDEFERIDO`, `DESISTENTE`, `IRREGULAR`), `situacao_catalogo` (`ATIVA`, `INATIVA`) e `papel_usuario` (`EQUIPE`, `ADMIN`, `SUDO`, `LEITURA`).

- `perfis`: `id` referencia `auth.users`, e-mail único, papel, nome completo, CPF (11 dígitos ou vazio), identificador de documentos (`identificador_doc`, até 5 caracteres alfanuméricos maiúsculos, configurado para ADMIN/SUDO) e data de criação. O trigger em `auth.users` cria o perfil com `EQUIPE`; o próprio usuário atualiza nome/CPF pela RPC `atualizar_meu_perfil`. O papel `SUDO` tem todos os privilégios de `ADMIN`, mas a troca de papel entre `EQUIPE`, `ADMIN` e `LEITURA` é exclusiva do `SUDO`; um `ADMIN` não promove nem rebaixa administradores, e o papel `SUDO` só é atribuído por SQL administrativo. `LEITURA` apenas consulta: não cria, edita ou exclui eventos, não altera perfil, não movimenta o kanban, não importa e não exporta agenda nem documentos. A listagem administrativa usa a RPC `listar_usuarios_admin()`, que mascara `SUDO` como `ADMIN` para quem não é `SUDO`.
- `bairros`: nome/chave únicos, apelidos, indicador de polígono e criação. `naturezas` tem nome/chave únicos, situação e criação. `tipos_espaco` tem ordem, nome/chave e palavras-chave.
- `excecoes_local`: origem única e destino; `abreviacoes_logradouro`: abreviação (PK) e expansão. Ambos participam da formação da chave de local.
- `eventos`: identificação administrativa, responsável, CPF/CNPJ, endereço/bairro, estrutura, textos de montagem/desmontagem, datas/horários, natureza, público, status, observações, campos derivados, exclusão lógica e auditoria. CPF/CNPJ e estrutura são obrigatórios em novos cadastros e ficam vazios nos processos antigos. `primeira_data` é derivada posteriormente por trigger. `local_chave` guarda a primeira via do endereço; `locais_chave` e `bairros_chave` guardam todas as vias e bairros de trajetos separados por vírgula. `bairro_id` só é preenchido quando há exatamente um bairro resolvido.
- `evento_ocorrencias`: uma ocorrência por `evento_id` e data, com início/fim. `evento_ocupacoes`: uma faixa semiaberta `[)` por bloco de datas.
- `importacoes`: nome, usuário, contagens e `desfazer_ate` com padrão de sete dias; a tabela registra a carga, mas a migration não implementa uma RPC de desfazer.
- `historico_status`: transição, autor, data e observação.
- `impedimentos`: endereço/chave, motivo, intervalo, ativo e autoria; exige `fim > inicio`.
- `auditoria_acesso`: identidade sequencial, evento, usuário, ação e criação; registra detalhes, exportações da agenda e documentos do processo gravados pelo cliente.
- Exclusão de eventos: exclusão lógica pela RPC `excluir_evento(p_evento)` (`SECURITY DEFINER`), restrita a ADMIN/SUDO; o registro permanece no banco para auditoria e não aparece nas consultas.
- Storage: bucket privado `confeccao_docs` com `alvara.docx` e `declaracao.docx` na raiz, limite de 5 MB e MIME restrito a `.docx`. A policy de leitura em `storage.objects` exige `authenticated`, `pode_escrever()` e `e_admin()`; `LEITURA` e perfis não administrativos não baixam os modelos diretamente.
- `diretores_alvara`: quatro linhas fixas (`ordem` 1–4) com nome, cargo e matrícula, usadas nos blocos de assinatura do alvará; leitura para autenticados e escrita apenas ADMIN/SUDO.

## Índices e extensões

`unaccent` e `pg_trgm` estão habilitadas. Há GIST para intervalos de ocorrências, ocupações e impedimentos; GIN trigram para `eventos.busca_texto` e `numero_processo`; GIN para os arrays `locais_chave` e `bairros_chave`; e índices B-tree para status, natureza, bairro, primeira data, chave de local ativa, histórico e auditoria. A coluna `evento_ocorrencias.data` também é indexada.

## Regras derivadas

`normalizar_texto` usa caixa alta, trim e colapsa espaços; `chave_comparacao` remove acentos. `chave_local` normaliza logradouro, expande abreviações e aplica cadeias de `excecoes_local` até 20 saltos. `derivar_tipo_espaco` compara os primeiros termos com palavras-chave ordenadas; sem resultado, o tipo é nulo. Público igual ou superior a 500 define `grande_porte`.

`expandir_datas` aceita datas únicas, listas e intervalos; recusa data inválida, intervalo invertido e intervalo acima de 366 dias. `ler_horarios` interpreta padrão e exceções por data, admite término no dia seguinte e recusa horários ausentes, inválidos, iguais ou padrão duplicado. Todos os instantes são construídos em `America/Maceio`.

## Ciclo de triggers

1. `sanitizar_evento_trigger` remove tags HTML e entidades dos campos textuais de evento.
2. `recalcular_evento_trigger` normaliza entradas, associa bairro, recria ocorrências e ocupações, calcula montagem/desmontagem, local/tipo/busca/grande porte e autoria de atualização.
3. `primeira_data_trigger` atualiza a primeira ocorrência quando datas mudam.
4. `historico_status_trigger` grava mudança de status; a RPC de Kanban fornece observação por GUC.
5. `bloqueio_autorizacao_trigger` recusa nova autorização sobreposta no mesmo local, salvo a GUC temporária da importação histórica.
6. `impedimento_trigger` recusa evento que sobreponha impedimento ativo; a importação não contorna esse bloqueio na versão final.
7. `impedimentos_recalcular_trigger` normaliza endereço/motivo, deriva chave e autoria; vazio gera `IMPEDIMENTO_ENDERECO`.
8. `excecoes_local_recalcular_trigger` executa `recalcular_chaves_por_excecao` após alteração do catálogo e atualiza eventos e impedimentos existentes.

## RLS efetiva

Todas as tabelas públicas indicadas têm RLS ativada. `authenticated` lê eventos não excluídos e catálogos; pode inserir evento somente se `pode_escrever()` (perfil autenticado diferente de `LEITURA`), após triggers, `criado_por = auth.uid()`, e atualizar eventos não excluídos também exigindo `pode_escrever()`. DELETE físico de eventos é de `ADMIN`/`SUDO`; exclusão usual é lógica. Catálogos, impedimentos, importações, `diretores_alvara` e perfis têm administração `e_admin()` (`ADMIN` ou `SUDO`); cada usuário lê diretamente apenas o próprio perfil, e a listagem administrativa completa passa pela RPC `listar_usuarios_admin()`, que mascara `SUDO` como `ADMIN` para atores que não são `SUDO`. O trigger `perfis_proteger_papel_trigger` bloqueia alteração de papel por quem não seja `SUDO` e impede alteração do próprio papel `SUDO` pela aplicação. As RPCs de escrita `mudar_status_evento` e `atualizar_meu_perfil` também recusam `LEITURA` via `pode_escrever()`.

Ocorrências e ocupações são somente leitura para autenticados (as policies de escrita foram removidas). `historico_status` é legível somente pelo autor da transição ou ADMIN/SUDO; a RPC restringe ainda a observação. `auditoria_acesso` aceita INSERT apenas quando `usuario_id = auth.uid()` e SELECT somente ADMIN/SUDO; não há policy de UPDATE/DELETE. Nenhuma policy concede acesso a `anon`.

## Conflitos e impedimentos

O bloqueio de autorização compara ocupações não excluídas de mesmo `local_chave`. O Kanban agrupa cadeias de sobreposição de eventos `PENDENTE` e `AUTORIZADO`: dois ou mais autorizados são `CRITICO`, um autorizado é `ATENCAO` e nenhum é `COTACAO_MULTIPLA`. A prévia de formulário `conflitos_previstos`, na definição final `0022`, compara todos os bairros do evento (inclusive trajetos separados por vírgula), resolvidos por catálogo/apelido, com fallback à chave do texto do bairro; locais parecidos continuam apenas aviso por endereço.
