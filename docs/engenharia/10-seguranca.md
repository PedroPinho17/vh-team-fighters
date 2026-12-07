# Segurança

## 1. Visão de ameaças (resumo)

| Área | Ameaça | Mitigação no código | Estado |
| --- | --- | --- | --- |
| Auth | Registo aberto / escalada | `disableSignUp`; roles; SUPER_ADMIN bypass só em RolesGuard | Implementado |
| Sessões | Sessão após desactivação | `user.active`; reject deactivated session | Implementado |
| Password reset | Enumeração / *flood* | Resposta genérica; limites endpoint + Redis por email | Implementado |
| RBAC | Editor acede a billing | Controllers charges/members só SA/ADMIN | Implementado |
| Input | Injection / payloads grandes | class-validator, Helmet, body limits | Implementado |
| Uploads | Upload arbitrário | Presign + MIME/pastas | Implementado |
| Rate limit | Abuso público | Redis / in-memory conforme rota | Implementado |
| Segredos | Fuga no repo | `.env` ignorado; só `.env.example` com nomes | Processo |
| Proxy | IP spoofing | `trust proxy: 1`; Better Auth `x-forwarded-for`; ver nota abaixo | Parcial / atenção ops |
| RGPD | Dados de menores / atletas | Consentimento; export/erase enrollments; ficha sensível só Admin | Implementado (âmbitos) |
| CSRF / cookies | Roubo de sessão | httpOnly, SameSite=Lax, Secure em prod | Implementado |

## 2. Detalhes implementados

- Password mínima 12 ([`auth.config.ts`](../../apps/api/src/auth/auth.config.ts)).
- Passkeys WebAuthn; `WEBAUTHN_RP_ID`.
- `mustChangePassword` bloqueia AdminGuard até change-password.
- AuditLog em operações sensíveis de clube/billing.
- Módulos desligados → 404/403.
- CI Trivy + `pnpm audit --audit-level=high`.

## 3. `x-forwarded-for` e Traefik

Em produção o Traefik/Coolify deve ser a única origem que define a cadeia `X-Forwarded-For` (ver [`GO_LIVE.md`](../GO_LIVE.md)). Better Auth usa o header para IP. O *helper* Nest de rate-limit documenta que **não** parseia XFF manualmente e confia em `req.ip` com `trust proxy: 1` ([`rate-limit.ts`](../../apps/api/src/common/rate-limit.ts), [`main.ts`](../../apps/api/src/main.ts)). Configuração incorrecta do proxy pode enfraquecer limites ou logs de IP.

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
