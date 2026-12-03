# RIPD — cenário Self-Hosted On-Premise

## Descrição e proporcionalidade

Neste cenário, a SPA e a API/banco são entregues em infraestrutura municipal, por intranet, VPN ou domínio institucional. Persistem os mesmos dados e finalidades do ROPA: gestão administrativa de eventos, auditoria, exportação e coordenação. A minimização incorporada continua aplicável: dashboard agregado, RLS, histórico com observação restrita e exportação selecionada.

## Matriz de riscos e medidas

- **Falha de disco ou ausência de backup redundante:** perda/corrupção. Mitigar com `pg_dump` automatizado, cópia cifrada e segregada, teste de restauração e responsabilidade nominal da TI.
- **Acesso físico ao servidor:** extração de dados ou interrupção. Mitigar com datacenter/sala controlada, inventário, registros de acesso, proteção de console e descarte seguro de mídia.
- **TLS interno ausente/incorreto:** interceptação na rede. Mitigar com certificado válido na intranet/VPN, HTTPS obrigatório, HSTS quando compatível e renovação monitorada.
- **Energia/rede local indisponível:** interrupção operacional. Mitigar com UPS, redundância e plano de continuidade/manual temporário aprovado.
- **Conta administrativa interna comprometida:** alteração/exfiltração. Mitigar com contas nominativas, menor privilégio, MFA/VPN, logs, revisão de ADMIN e segregação entre operação e desenvolvimento.
- **Backup/log local excessivamente acessível:** vazamento secundário. Mitigar com criptografia, controle de acesso, retenção definida e auditoria.

## Transferência e resposta

O risco de transferência internacional dos arts. 33–36 é eliminado somente se não houver provedor, suporte, DNS, backup ou telemetria externa que receba dados pessoais. Qualquer exceção reabre a análise e exige atualização do ROPA/RIPD.

Em incidente: conter acesso, preservar evidência, avaliar impacto, informar imediatamente Controlador/Encarregado, restaurar ambiente verificado e deliberar comunicação à ANPD/titulares nos termos do art. 48. Documentar causa, dados atingidos, providências e lições. A aprovação deste RIPD depende de validação da TI municipal, Encarregado e jurídico.
