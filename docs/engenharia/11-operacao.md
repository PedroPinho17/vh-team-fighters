# Operação

## 1. Setup local (Windows)

Pré-requisitos: Node 22, pnpm 9, Docker Desktop.

1. `pnpm install`
2. Copiar `.env.example` → `.env` (nunca commitar `.env`)
3. Em `DATABASE_URL` / `REDIS_URL` preferir **`127.0.0.1`** (evita IPv6 `localhost` no Windows)
4. `pnpm docker:up` (perfil `local`: Postgres 5435, Redis 6382, Garage, Mailpit 8025)
5. `pnpm db:migrate` (ou scripts `db:deploy` conforme README)
6. `pnpm db:seed`
7. `pnpm dev` — web **:3000**, API **:3001** (não há serviço em 3002 neste repo)

**Build Next local:** `NEXT_STANDALONE=false` (symlinks no Windows).

**Nota só neste PC de trabalho:** se certificados de sistema forem necessários para pnpm/Node, usar no *shell* `$env:NODE_OPTIONS="--use-system-ca"` — não é regra do projeto nem deve ir para `.env`.

## 2. Nomes de variáveis (`.env.example`)

Apenas **nomes** (nunca valores). Ficheiro: [`.env.example`](../../.env.example).

Postgres/Redis: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `COMPOSE_PROFILES`, `DATABASE_URL`, `REDIS_URL`, `DATABASE_POOL_MAX`, `AUTH_DATABASE_POOL_MAX`

Auth/app: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `INTERNAL_API_URL`, `WEBAUTHN_RP_ID`, `TRUST_PROXY_HOPS` (0–3, omissão 1: saltos de proxy em que o Express confia para resolver `req.ip` / `X-Forwarded-For`), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`

S3/Garage: `S3_ENDPOINT`, `S3_PUBLIC_URL`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_FORCE_PATH_STYLE`, `S3_PUBLIC_INCLUDE_BUCKET`, `S3_CORS_ORIGINS`, `S3_ENABLE_WEBSITE`, `NEXT_PUBLIC_S3_PUBLIC_URL`, `NEXT_PUBLIC_S3_BUCKET`, `NEXT_PUBLIC_S3_INCLUDE_BUCKET`, `GARAGE_RPC_SECRET`

Backup: `BACKUP_S3_BUCKET`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_REGION`, `BACKUP_AGE_RECIPIENT`

SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `ENROLLMENT_NOTIFY_TO`

Observabilidade / LLM / DeepL: `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_ADMIN`, `LLM_MODEL_PUBLIC`, `LLM_TIMEOUT_MS`, `PUBLIC_CHAT_DAILY_LIMIT`, `DEEPL_API_KEY`

## 3. Migrações e seed

- Desenvolvimento: scripts em `package.json` raiz / `@vh/database` (`migrate:dev`, `seed`).
- Produção: `db:deploy` + seed controlado + `promote-super-admin` — ver [`GO_LIVE.md`](../GO_LIVE.md).

## 4. Backups

Procedimentos em [`RUNBOOK.md`](../RUNBOOK.md) e GO_LIVE (`pg_dump` / restore; bucket de backup opcional). A CI testa round-trip dump/restore.

## 5. Deploy

Outline: Postgres + Redis + S3/R2 → API interna :3001 → Web :3000 → Traefik mesmo domínio `/` e `/api`. Detalhe: [`docker/COOLIFY.md`](../../docker/COOLIFY.md) e [`GO_LIVE.md`](../GO_LIVE.md).

**Tipos de letra:** Bebas Neue e DM Sans são servidos pelo próprio site com `next/font/local` (ficheiros `.woff2` latin + latin-ext do Fontsource). O build e o browser nunca pedem nada a `fonts.googleapis.com` / `fonts.gstatic.com`, o que funciona em redes que bloqueiam o Google e evita enviar IPs de visitantes ao Google (RGPD). Ficheiros e licenças OFL em `apps/web/src/fonts` (carregamento em [`index.ts`](../../apps/web/src/fonts/index.ts)); o teste `self-hosted-fonts.spec.ts` falha se alguém voltar a importar `next/font/google`.

## 6. Troubleshooting

| Sintoma | Ação |
| --- | --- |
| `EADDRINUSE` 3000/3001 | Terminar processo Node anterior; confirmar portas no Task Manager |
| `.next` stale / erros estranhos de build | Apagar `apps/web/.next` e rebuild com `NEXT_STANDALONE=false` |
| Migração «already registered» / drift | Não editar migrações aplicadas; criar nova; alinhar com `migrations.spec.ts` |
| Windows DB connection | Usar `127.0.0.1` na URL |
| Mailpit | UI http://127.0.0.1:8025 com perfil local |
