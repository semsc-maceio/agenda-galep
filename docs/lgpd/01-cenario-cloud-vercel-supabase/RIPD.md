# RIPD — cenário Cloud (Vercel + Supabase)

## Objeto e método

Este Relatório de Impacto à Proteção de Dados descreve a operação da Agenda de Eventos SEMSC no cenário Vercel + Supabase. É documento de apoio ao Controlador e deve ser validado pelo Encarregado e pela área jurídica/tecnologia antes da produção. Atende à estrutura mínima do art. 38 da LGPD: dados tratados, metodologia/coleta, salvaguardas e análise de risco. Não substitui ato administrativo ou avaliação contratual.

Fluxo: servidor autenticado insere/manual ou importa CSV; SPA envia dados por TLS; PostgreSQL aplica RLS, triggers e RPCs; pessoas autorizadas consultam telas ou geram exportações. Dados de autoria e de histórico têm visibilidade reduzida; auditoria registra leitura de detalhe e exportação por evento. O dashboard recebe agregados, sem linhas individualizadas.

## Necessidade e proporcionalidade

Nome do responsável, número do processo e e-mail funcional viabilizam identificação administrativa, responsabilização e contato institucional. Local, data, horário, natureza, público e status são necessários à agenda e à coordenação. O sistema não deve inserir dados sensíveis ou informações excessivas em observações. O dashboard é minimizado por desenho; histórico oculta observação para quem não seja o autor ou ADMIN. A exportação deve conter somente campos indispensáveis ao destinatário institucional.

## Riscos e salvaguardas

- **Transferência internacional/EUA:** risco de acesso/armazenamento fora do território nacional. Mitigação obrigatória: DPA/instrumento contratual e análise dos arts. 33–36, região e suboperadores confirmados, instruções ao operador, minimização e revisão jurídica.
- **Indisponibilidade de terceiros:** perda de acesso a agenda/atendimento. Mitigação: backup testado, plano de continuidade, inventário de contatos e exportação operacional mínima aprovada.
- **Credencial comprometida:** leitura/exportação indevida. Mitigação: contas individuais, MFA quando disponível, menor privilégio, revisão de ADMIN, revogação de sessão/chave, RLS e auditoria.
- **Falha de mapa/rate limit:** indisponibilidade da base cartográfica, sem afetar banco. Mitigação implementada: GeoJSON local de bairros e troca de OSM para CARTO Positron; monitorar termos/limites dos provedores.
- **Exposição por exportação:** arquivo fora da finalidade. Mitigação: seleção consciente, aviso sobre não autorizados, trilha de auditoria e regras de uso; complementar com classificação, destinatário e armazenamento institucional.
- **XSS e escrita indevida:** mitigação implementada: CSP, sanitização HTML, RLS e remoção de escrita direta em tabelas derivadas.

## Plano de resposta a incidente

1. Receber e registrar alerta; preservar evidências e data/hora.
2. Conter: revogar sessões/chaves, remover privilégio, pausar exportação ou isolar integração, sem apagar logs.
3. Avaliar dados, titulares, período, extensão, origem, risco e medidas de mitigação.
4. Comunicar o Controlador/Encarregado imediatamente. O Controlador avalia comunicação à ANPD e titulares nos termos do art. 48 e regulamentação aplicável, com descrição, consequências, medidas e contato.
5. Recuperar com backup verificado, corrigir causa, documentar decisão e revisar ROPA/RIPD.

## Risco residual e aprovação

Risco residual relevante: dependência e possível transferência internacional no serviço em nuvem. A ativação depende de aceite formal do Controlador, DPO/Encarregado, TI e jurídico, com a configuração/contrato real anexados. Reavaliar ao mudar fornecedor, região, finalidade, categoria de dados ou controles.
