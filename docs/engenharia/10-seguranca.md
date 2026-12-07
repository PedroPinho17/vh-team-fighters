# Segurança

## 1. Visão de ameaças (resumo)

| Área | Ameaça | Mitigação no código | Estado |
| --- | --- | --- | --- |
| Auth | Registo aberto / escalada | `disableSignUp`; roles; SUPER_ADMIN bypass só em RolesGuard | Implementado |
| Sessões | Sessão após desativação | `user.active`; reject deactivated session | Implementado |
| Reposição de palavra-passe | Enumeração / *flood* | 429 por IP; corpo genérico só no limite por email (Redis) | Implementado |
| RBAC | Editor acede a faturação | Controllers charges/members só SA/ADMIN | Implementado |
| Input | Injection / payloads grandes | class-validator, Helmet, body limits | Implementado |
| Carregamentos | Carregamento arbitrário | Presign + MIME/pastas | Implementado |
| Rate limit | Abuso público | Redis / in-memory conforme rota | Implementado |
| Segredos | Fuga no repo | `.env` ignorado; só `.env.example` com nomes | Processo |
| Proxy | IP spoofing | `TRUST_PROXY_HOPS`; Express + `clientIp`; ver §3 | Implementado (com ops) |
| RGPD | Dados de menores / atletas | Consentimento; export/erase enrollments; ficha sensível só Admin | Implementado (âmbitos) |
| CSRF / cookies | Roubo de sessão | httpOnly, SameSite=Lax, Secure em prod | Implementado |

## 2. Detalhes implementados

- Palavra-passe mínima 12 ([`auth.config.ts`](../../apps/api/src/auth/auth.config.ts)).
- Chaves de acesso WebAuthn; `WEBAUTHN_RP_ID`.
- `mustChangePassword` bloqueia AdminGuard até change-password.
- AuditLog em operações sensíveis de clube/faturação.
- Módulos desligados → 404/403.
- CI Trivy + `pnpm audit --audit-level=high`.

## 3. IP do cliente, `X-Forwarded-For` e Traefik

**Regra única:** só o **Express** interpreta `X-Forwarded-For`. Confia em exatamente `TRUST_PROXY_HOPS` saltos de proxy (variável de ambiente, inteiro 0–3, omissão **1**). Better Auth **não** analisa XFF: lê apenas o cabeçalho `x-vh-client-ip`.

Em **cada** pedido à API, `mountAuthIpMiddleware` **remove** qualquer `x-vh-client-ip` enviado pelo cliente e **grava** o valor de `clientIp(req)` (IP já resolvido pelo Express). Esse cabeçalho alimenta `/api/auth/*` e as chamadas servidor a `auth.api.*` (por exemplo a alteração de palavra-passe em `/api/me/change-password`, que reenvia `req.headers` via `fromNodeHeaders`). Os limitadores Nest usam o mesmo `clientIp(req)` ([`rate-limit.ts`](../../apps/api/src/common/rate-limit.ts)).

Implementação:

- [`env.ts`](../../apps/api/src/env.ts) valida `TRUST_PROXY_HOPS`.
- [`main.ts`](../../apps/api/src/main.ts): `app.set("trust proxy", hops)`; o middleware de IP é o **primeiro** middleware Express (antes de Helmet, CORS, *body parsers* e rotas Nest).
- [`auth-ip.middleware.ts`](../../apps/api/src/auth/auth-ip.middleware.ts): carimba o IP em todos os pedidos; só encaminha para Better Auth se o caminho for `/api/auth` ou `/api/auth/…`.
- [`auth.config.ts`](../../apps/api/src/auth/auth.config.ts): `authIpAddressHeaders = ["x-vh-client-ip"]`; sem `trustedProxies` no Better Auth.

**Operação (Traefik / Coolify):**

- O proxy deve **substituir** a cadeia XFF (não usar `forwardedHeaders.insecure`).
- A porta **3001** da API não deve ser acessível na Internet sem proxy — apenas a web (`:3000`) ou Traefik no mesmo domínio.
- Topologia válida: (A) só web exposta e Next faz *rewrite* `/api` → `INTERNAL_API_URL` (XFF reencaminhado); ou (B) Traefik encaminha `/api/*` diretamente à API. Em ambos os casos `TRUST_PROXY_HOPS=1` é o valor típico com um salto de proxy.
- Com **Cloudflare** à frente: configurar `forwardedHeaders.trustedIPs` no Traefik para os intervalos Cloudflare e manter `TRUST_PROXY_HOPS=1`.
- **Verificação:** um `curl` externo com XFF forjado não deve alterar o IP que a API regista/limita (testar com cabeçalho `x-vh-client-ip` ignorado e IP real vindo do proxy).

## 4. RGPD

- `Enrollment.privacyConsent` / `consentAt`.
- `gdpr-export` / `gdpr-erase` admin.
- Página `/privacidade`.
- Campos `address`, `citizenCardNumber`, NIF, encarregados — backoffice Admin; NEVER_TRANSLATE para PII.
- Foto de membro: nota de privacidade em GO_LIVE.

## 5. Pendente / a reforçar

- Completar `aria-invalid` em formulários Parcial ([`ux-checklist.md`](../ux-checklist.md)) — acessibilidade, não só segurança.
- Cron automático de lembretes (hoje manual) — risco operacional, não de intrusão.
- Revisão contínua de dependências (Trivy ignore list).
- Política formal de retenção de AuditLog / backups — **A confirmar com o clube**.