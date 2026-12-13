# Go-Live — VH Team Fighters

Checklist prático para colocar o monorepo em produção (VPS + Coolify / Docker). Sem credenciais neste documento.

## 1. Variáveis de ambiente obrigatórias

Copiar de `.env.example` e preencher **no servidor** (nunca commitar `.env`).

| Área | Variáveis |
|------|-----------|
| App | `NODE_ENV=production`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL` (em prod: same-origin / proxy `/api`) |
| Postgres | `DATABASE_URL` **ou** `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` / `POSTGRES_HOST` |
| Redis | `REDIS_PASSWORD` (obrigatória no compose de produção; `openssl rand -hex 32`); `REDIS_URL` só fora do compose (no compose o *entrypoint* monta-o com a palavra-passe) |
| Better Auth | `BETTER_AUTH_SECRET` (≥32 chars), `BETTER_AUTH_URL` (= URL pública do site), `WEBAUTHN_RP_ID` (= domínio) |
| Media R2 (público) | `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_PUBLIC_URL`, `S3_CORS_ORIGINS` (origens HTTPS; sem `*`) |
| Backup R2 (privado) | `BACKUP_S3_BUCKET` (≠ `S3_BUCKET`), `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, opcional `BACKUP_S3_REGION=auto`, `BACKUP_AGE_RECIPIENT` |
| Email (Resend SMTP) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `ENROLLMENT_NOTIFY_TO` (email real do clube) |
| Groq / LLM (€0 Free Tier) | `LLM_API_KEY`, `LLM_MODEL_ADMIN` (ex. `openai/gpt-oss-120b`), `LLM_MODEL_PUBLIC` (ex. `openai/gpt-oss-20b`), `PUBLIC_CHAT_DAILY_LIMIT` (omissão `300`) |
| Seed admin | `ADMIN_EMAIL`, `ADMIN_PASSWORD` (≥12), `ADMIN_NAME` |
| Auditoria | `AUDIT_LOG_RETENTION_MONTHS` (omissão `24`; prazo a confirmar com o clube) |

Opcional: `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`, `DEEPL_API_KEY` (tradução EN/ES/FR do site público; sem chave o site fica em português).

## 2. Deploy Docker / Coolify na VPS

1. Clonar o repositório na VPS e configurar o `.env` de produção.
2. Subir com o compose de produção:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

No Coolify: apontar o stack ao mesmo ficheiro (`docker-compose.prod.yml`), injectar as env vars, e garantir que **só** a web fica exposta (API na rede interna em `:3001` via proxy `/api`).

**Obrigatório antes do primeiro deploy: papel da base de dados da API (`vh_app`).** Definir no Coolify `APP_DB_USER=vh_app` e `APP_DB_PASSWORD` (gerada, pelo menos 16 caracteres) **antes** do primeiro arranque. Com o volume do Postgres vazio, o arranque cria `vh_app` sozinho e a API nunca se liga como superutilizador. Passos e verificação em [`engenharia/11-operacao.md`](engenharia/11-operacao.md#7-papel-da-api-na-base-de-dados) §7 («Primeiro deploy»). Sem as variáveis a API funciona na mesma, mas com o superutilizador da imagem e um aviso nos registos; não ir para produção assim.

3. Aplicar schema, seed e promover o primeiro SUPER_ADMIN (a partir da máquina com `DATABASE_URL` apontando à base de prod, ou num one-off do contentor API):

```bash
pnpm db:deploy
pnpm db:seed
pnpm db:promote-super-admin
```

4. Verificar: `GET /api/health` e `GET /api/ready` → 200; login em `/admin`; toggles em `/admin/modulos` (activar `public_chat` só quando o Groq estiver configurado).

### Rate limit da reposição de palavra-passe e IP do cliente

**Regra:** só o Express interpreta `X-Forwarded-For`, com `TRUST_PROXY_HOPS` (inteiro 0–3, omissão **1** em produção). Em **cada** pedido à API, o middleware remove qualquer `x-vh-client-ip` do cliente e grava o IP resolvido por Express (`clientIp(req)`). Better Auth **não** lê XFF: usa esse cabeçalho em `/api/auth/*` e em chamadas `auth.api.*` no servidor (ex.: alteração de palavra-passe). Os limitadores Nest usam o mesmo `clientIp(req)`.

| Limite | Comportamento |
| --- | --- |
| Por IP (pedido 5/300s, reset 5/60s) | **HTTP 429** quando excedido |
| Por email (Redis, 3/15 min) | Corpo genérico de sucesso (não revela se a conta existe) |

**Proxy (Traefik / Coolify):** substituir XFF (sem `forwardedHeaders.insecure`); não expor a porta **3001** sem proxy. Com Cloudflare, restringir `forwardedHeaders.trustedIPs` aos intervalos Cloudflare e manter `TRUST_PROXY_HOPS=1`.

**Topologia:** pode expor só a web (`:3000`) com *rewrite* Next `/api` → `INTERNAL_API_URL` (ver `apps/web/next.config.ts`), **ou** encaminhar `/api/*` no Traefik diretamente à API — em ambos os casos um salto de proxy e `TRUST_PROXY_HOPS=1` são típicos.

**Verificação:** pedido externo com XFF forjado não deve mudar o IP usado para limites/logs. Detalhe: [`docs/engenharia/10-seguranca.md`](engenharia/10-seguranca.md).

## 3. DNS e email

1. **Domínio do site:** registo A (e AAAA se IPv6) para o IP da VPS / Coolify. TLS via Coolify ou proxy reverso.
2. **Cloudflare R2 — media pública:** domínio custom no bucket público (ou URL `pub-….r2.dev`). CORS com a origem HTTPS do site. `S3_PUBLIC_URL` / `NEXT_PUBLIC_S3_PUBLIC_URL` **sem** `/bucket` no path.
3. **Cloudflare R2 — media privada:** bucket **privado** próprio (`S3_PRIVATE_BUCKET`, obrigatório em produção, diferente de `S3_BUCKET`): sem acesso público, sem domínio, CORS só `PUT` para a origem do site. O mesmo token R2 tem de poder ler e escrever nos dois *buckets*.
4. **Cloudflare R2 — backups:** bucket **privado** separado; sem website público.
5. **Resend:** verificar o domínio e publicar SPF, DKIM e DMARC no DNS. Confirmar envio de teste (inscrição ou lembrete) com `ENROLLMENT_NOTIFY_TO` real.

### Fotografias de atletas (`members/`) — privacidade

As fotografias da ficha de atleta/sócio (`members/`), os CV dos treinadores (`cvs/`) e os documentos do assistente (`assistant-docs/`) ficam no **bucket privado** (`S3_PRIVATE_BUCKET`), sem leitura anónima nem website. O backoffice lê-os pela API, com sessão e permissão: `GET /api/admin/media/private/members/…` para quem vê atletas, sócios, inscritos ou pagamentos; `…/cvs/…` para quem gere Lutadores / Treinadores. O CV público de um treinador publicado continua em `/api/public/people/:id/cv`. A restante media continua no bucket público.

Se já houver ficheiros no bucket público (deploy anterior a esta alteração), movê-los com o script de [`engenharia/11-operacao.md`](engenharia/11-operacao.md) §9.

## 4. Backup diário da base e teste de restauro

Script: `scripts/backup-db.sh` (exige cliente `pg_dump` major 16, alinhado com Postgres do projeto).

```bash
# Dump local (sem upload)
DATABASE_URL='postgresql://…' bash scripts/backup-db.sh

# Dump + upload para bucket privado (nunca para S3_BUCKET de media)
BACKUP_UPLOAD=1 \
  BACKUP_S3_BUCKET=vh-backups \
  BACKUP_S3_ENDPOINT="https://<account>.r2.cloudflarestorage.com" \
  BACKUP_S3_ACCESS_KEY_ID="…" BACKUP_S3_SECRET_ACCESS_KEY="…" BACKUP_S3_REGION=auto \
  DATABASE_URL="…" bash scripts/backup-db.sh
```

Agendar diariamente (cron / Coolify scheduled task), de preferência com `BACKUP_AGE_RECIPIENT` para encriptar antes do upload.

**Teste de restauro (obrigatório antes do go-live e periodicamente):**

```bash
# Se .dump.age: age --decrypt -i chave.txt -o restore.dump ficheiro.dump.age
createdb vh_restore_test
pg_restore -d "$RESTORE_URL" --clean --if-exists --no-owner --no-acl restore.dump
# Validar login + /api/ready numa instância descartável; depois dropar vh_restore_test
```

## 5. Checklist rápido no dia D

- [ ] `.env` de prod completo (Auth, R2 público + privado, SMTP, LLM)
- [ ] **`APP_DB_USER=vh_app` e `APP_DB_PASSWORD` definidos antes do primeiro arranque**; registos do `postgres` e da API sem «AVISO» sobre o papel da base (11-operacao.md §7)
- [ ] **`REDIS_PASSWORD` definido** (sem ele o compose de produção não arranca)
- [ ] Compose prod a correr; `/api/ready` OK; `docker compose ps` mostra `redis`, `api` e `web` como `healthy`
- [ ] Aplicação Renovate (gratuita) instalada no repositório no GitHub, para receber os PR de atualização das imagens e Actions fixas por digest/SHA (`renovate.json`)
- [ ] `db:deploy` + `db:seed` + `db:promote-super-admin`
- [ ] Super Admin entra e configura o segundo fator (aplicação de autenticação ou passkey) em `/admin/segundo-fator`; códigos de recuperação guardados fora do servidor. Repetir para cada Admin / Presidente
- [ ] DNS A/AAAA + HTTPS; R2 media CORS; Resend SPF/DKIM/DMARC
- [ ] Backup diário agendado + **um** restauro de teste feito
- [ ] Módulos públicos revistos em `/admin/modulos` (`payments`, `public_chat`, etc.)
- [ ] CSP: depois de uma a duas semanas sem linhas `[csp]` inesperadas nos registos da web, definir `CSP_ENFORCE=true` e reiniciar a web (10-seguranca.md §2)
- [ ] Graduações públicas: para cada atleta que aparece no site, registar a autorização de publicação (ficha do atleta, separador «Privacidade»; encarregado de educação para menores). Sem ela o atleta não aparece
- [ ] Prazo de retenção do `AuditLog` confirmado com o clube (`AUDIT_LOG_RETENTION_MONTHS`, omissão 24 meses)
- [ ] Bucket privado criado (`S3_PRIVATE_BUCKET`), sem acesso público; numa base com ficheiros antigos, script de mudança corrido (11-operacao.md §9)
- [ ] Chat público: mensagem de teste + confirmar 429/tecto diário não esgotam o Free Tier em uso normal

Tipos de letra servidos pelo próprio site, sem pedidos ao Google (licenças OFL em `apps/web/src/fonts`); ver [`engenharia/11-operacao.md`](engenharia/11-operacao.md#5-deploy).
