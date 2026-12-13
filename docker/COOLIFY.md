# Coolify deployment notes

## Services

1. **PostgreSQL** — managed DB or Coolify Postgres
2. **Redis** — managed Redis, sempre com palavra-passe (`REDIS_PASSWORD` no compose de produção; com Redis gerido, a palavra-passe vai no `REDIS_URL`)
3. **S3** — external S3-compatible storage (R2/Garage); não publicar MinIO com defaults
4. **API** — Dockerfile `apps/api/Dockerfile`, port `3001` (só rede interna — não expor à Internet)
5. **Web** — Dockerfile `apps/web/Dockerfile`, port `3000`

## Reverse proxy

Prefer a single domain. Two valid layouts (choose one; do not expose API :3001 on the public Internet):

**A — Web only (matches `docker-compose.prod.yml`):** Traefik → web `:3000`; Next rewrites `/api/:path*` to `INTERNAL_API_URL` (`http://api:3001`). X-Forwarded-For is forwarded unchanged; set `TRUST_PROXY_HOPS=1` on the API.

**B — Split routes:** Traefik sends `/` to web and `/api/*` directly to api `:3001` on the internal network. Still `TRUST_PROXY_HOPS=1`.

Set:

- `BETTER_AUTH_URL=https://vhteamfighters.pt`
- `NEXT_PUBLIC_APP_URL=https://vhteamfighters.pt`
- `NEXT_PUBLIC_API_URL=https://vhteamfighters.pt`

This keeps Better Auth cookies on the same site.

## Build args (web)

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_S3_PUBLIC_URL` (R2: `https://pub-….r2.dev` ou domínio custom, **sem** `/bucket`)
- `NEXT_PUBLIC_S3_BUCKET` (só se `NEXT_PUBLIC_S3_INCLUDE_BUCKET=true`)
- `NEXT_PUBLIC_SENTRY_DSN` (optional)

No bucket R2 público (`S3_BUCKET`): activar acesso público e CORS (`GET`/`PUT`/`HEAD`) para a origem do site. No bucket R2 privado (`S3_PRIVATE_BUCKET`, na API): **sem** acesso público, CORS só `PUT` para a origem do site.

## Runtime env (api)

See root `.env.example`. Minimum:

- `DATABASE_URL` (em compose é montado pelo *entrypoint* a partir de `POSTGRES_*`)
- `APP_DB_USER` / `APP_DB_PASSWORD` (**obrigatórios antes do primeiro deploy**): papel da API sem superutilizador. Num volume vazio o Postgres cria-o no arranque; numa base com dados, correr `sh /opt/vh/db-app-role.sh` no contentor `postgres` (ver `docs/engenharia/11-operacao.md` §7). Sem eles a API usa `POSTGRES_USER` e regista um aviso.
- `REDIS_PASSWORD` (compose de produção, obrigatória) ou `REDIS_URL` com palavra-passe (Redis gerido)
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL`
- `S3_*` (incl. `S3_CORS_ORIGINS` = origem HTTPS do site; não `*`)
- `SMTP_*`
- `ENROLLMENT_NOTIFY_TO`
- `SENTRY_DSN` (optional)

API entrypoint runs TypeORM `node dist/migrate.js` before start.
