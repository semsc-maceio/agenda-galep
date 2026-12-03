# Guia de implantação e infraestrutura

## Pré-requisitos comuns

Use Node compatível com o lockfile, aplique as migrations na ordem `0001` a `0018`, execute `npm ci`, `npm run build` e o checklist de qualidade. Configure somente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no front-end; a chave publicável pode compor o bundle, mas nunca use chave de serviço nele. Proteja credenciais administrativas fora do repositório e separe ambientes de desenvolvimento e produção.

## Cenário 1 — Vercel + Supabase Cloud

1. Criar projeto Supabase, configurar Auth e aplicar migrations com `supabase db push --remote` ou mecanismo equivalente.
2. No projeto Vercel, definir as duas variáveis `VITE_*` por ambiente e publicar o build Vite.
3. Confirmar `vercel.json`: `nosniff`, `DENY`, `strict-origin-when-cross-origin`, política de permissões sem câmera/microfone/geolocalização, HSTS de 63.072.000 segundos com subdomínios, CSP restritiva e cache imutável para `/assets/`.
4. Validar CSP com Supabase WebSocket/HTTPS e tiles OSM/CARTO, login, RLS, RPCs e exportação.
5. Programar backup/restauração segundo a capacidade contratada do banco, testar restauração e manter inventário das migrations aplicadas. Rotacionar chaves comprometidas, revogar sessões se necessário e atualizar as variáveis de ambiente/publicar novamente.

## Cenário 2A — Supabase auto-hospedado

Implantar a composição oficial do Supabase em servidores sob responsabilidade municipal, com volumes persistentes, banco PostgreSQL, gateway/API/Auth e painel de administração restrito. Posicionar Nginx ou Caddy como proxy reverso para o build estático e os serviços; entregar TLS por certificado interno ou público conforme o acesso. Configurar URL pública, JWT e chaves de cliente compatíveis com a SPA, então aplicar o mesmo conjunto de migrations.

Não exponha PostgreSQL, painel administrativo ou chave de serviço à internet. Permita apenas 443 ao proxy; se administração remota for necessária, use VPN, MFA e lista de origem. Mantenha logs de proxy e banco, monitoramento de capacidade e atualização controlada da imagem/stack com backup validado antes da mudança.

## Cenário 2B — PostgreSQL + PostgREST + emissor JWT

Provisionar PostgreSQL com `unaccent`, `pg_trgm`, schemas `auth` e `public` e as funções/migrations do repositório. Configurar PostgREST com papel anônimo/autenticado e JWT. O emissor de JWT deve criar tokens contendo o sujeito UUID que faça `auth.uid()` resolver o usuário, pois RLS, auditoria e autoria dependem disso. Servir o `dist/` por Nginx e encaminhar apenas API/Auth necessários. Este cenário exige implementar autenticação compatível: o repositório não contém microserviço emissor de JWT.

## Operação segura

- Backup: executar `pg_dump` automatizado, armazenar cópia cifrada separada, definir retenção por norma municipal e testar restauração regularmente. A documentação não presume prazo porque ele não está definido no código.
- TLS: renovar certificados antes do vencimento e usar TLS também entre proxy e serviços quando cruzarem rede não confiável.
- Continuidade: usar réplica/backup testado, UPS e redundância de rede conforme criticidade; fazer atualização com instância paralela ou janela aprovada. O repositório não implementa orquestração sem downtime.
- Acesso: firewall de menor privilégio, contas individuais, revisão de ADMIN, MFA/VPN onde disponível e rotação de segredos.
- Pós-deploy: testar uma sessão `EQUIPE`, uma `ADMIN`, escrita de evento, bloqueio de impedimento, dashboard, tiles primários/fallback e auditoria.
