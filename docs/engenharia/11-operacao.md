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

Postgres/Redis: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `APP_DB_USER`, `APP_DB_PASSWORD` (papel da API, ver §7), `COMPOSE_PROFILES`, `DATABASE_URL`, `REDIS_URL`, `REDIS_PASSWORD` (obrigatória no compose de produção; o *entrypoint* junta-a ao `REDIS_URL`), `DATABASE_POOL_MAX`, `AUTH_DATABASE_POOL_MAX`

Auth/app: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `INTERNAL_API_URL`, `WEBAUTHN_RP_ID`, `TRUST_PROXY_HOPS` (0–3, omissão 1: saltos de proxy em que o Express confia para resolver `req.ip` / `X-Forwarded-For`), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`

S3/Garage: `S3_ENDPOINT`, `S3_PUBLIC_URL`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_PRIVATE_BUCKET` (ver §9), `S3_FORCE_PATH_STYLE`, `S3_PUBLIC_INCLUDE_BUCKET`, `S3_CORS_ORIGINS`, `S3_ENABLE_WEBSITE`, `NEXT_PUBLIC_S3_PUBLIC_URL`, `NEXT_PUBLIC_S3_BUCKET`, `NEXT_PUBLIC_S3_INCLUDE_BUCKET`, `GARAGE_RPC_SECRET`, `GARAGE_ADMIN_URL`, `GARAGE_ADMIN_TOKEN` (ver §9)

Backup: `BACKUP_S3_BUCKET`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_REGION`, `BACKUP_AGE_RECIPIENT`

SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `ENROLLMENT_NOTIFY_TO`

CSP (web): `CSP_ENFORCE` (omissão `false`: só relatório), `CSP_IMG_SRC`, `CSP_CONNECT_SRC` (origens extra); ver [`10-seguranca.md`](10-seguranca.md) §2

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

## 7. Papel da API na base de dados

A imagem oficial do Postgres cria `POSTGRES_USER` como superutilizador. Sem mais nada, a API e as migrações ligam-se com ele, e uma falha na API passa a dar controlo de todo o servidor Postgres. O papel próprio da API (`vh_app`) não é superutilizador e é dono só dos objetos da aplicação.

**O que fica a funcionar:** as migrações (correm com o papel da API, que é dono dos esquemas e tem `CREATE` na base), o assistente (`SET LOCAL ROLE` para os quatro papéis do assistente) e o resto da API. `pg_dump` e restauros continuam a usar `POSTGRES_USER`.

### Primeiro deploy (base nova): obrigatório

Produção arranca já com `vh_app`, nunca com o superutilizador:

1. **Antes** do primeiro *deploy*, gerar uma palavra-passe longa (pelo menos 16 caracteres; por exemplo `openssl rand -hex 24`) e definir no Coolify `APP_DB_USER=vh_app` e `APP_DB_PASSWORD=<essa palavra-passe>`. O `docker-compose.prod.yml` passa-as aos contentores `postgres` e `api`.
2. Fazer o primeiro *deploy*. Com o volume do Postgres ainda vazio, o script [`docker/db-app-role.sh`](../../docker/db-app-role.sh) corre como script de arranque (`/docker-entrypoint-initdb.d/10-app-role.sh`) e cria `vh_app` antes de a API arrancar. A API e as migrações ligam-se logo com ele.
3. Confirmar:
   - nos registos do `postgres` não aparece «AVISO: APP_DB_PASSWORD não definido»;
   - nos registos da API não aparece «AVISO: … superutilizador»;
   - `/api/health` responde `ok`.

Se as variáveis faltarem no primeiro arranque, o Postgres arranca na mesma (o script só avisa) e a API usa `POSTGRES_USER`. Nesse caso, seguir «Base existente» abaixo. O script de arranque só corre com o volume vazio: num volume que já tenha dados, também é «Base existente». A CI faz este caminho no job *compose-smoke* e verifica que a ligação da própria API tem `rolsuper = false`.

### Base existente (já com dados)

Não correr nada em produção sem cópia de segurança recente ([`RUNBOOK.md`](../RUNBOOK.md)).

1. Com esta versão em produção (sem `APP_DB_USER`/`APP_DB_PASSWORD`), a API usa `POSTGRES_USER` e regista o aviso «… superutilizador». O contentor `postgres` já tem o script em `/opt/vh/`.
2. Gerar uma palavra-passe longa (pelo menos 16 caracteres; por exemplo `openssl rand -hex 24`) e guardá-la no gestor de segredos do Coolify.
3. No terminal do contentor `postgres` (Coolify → Terminal), com o superutilizador da imagem:

   ```sh
   APP_DB_USER=vh_app APP_DB_PASSWORD="<a palavra-passe do passo 2>" sh /opt/vh/db-app-role.sh
   ```

   O script ([`docker/db-app-role.sh`](../../docker/db-app-role.sh) + [`docker/db-app-role.sql`](../../docker/db-app-role.sql)) é idempotente e pode correr mais de uma vez:
   - cria ou atualiza `vh_app` com `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE` e a palavra-passe;
   - cria os papéis do assistente que faltem e dá-os a `vh_app` (`WITH ADMIN OPTION`);
   - dá-lhe `CONNECT`, `CREATE` e `TEMPORARY` na base;
   - passa para ele a posse dos esquemas `public`, `assistant_admin` e `assistant_public` e de tudo o que lá está.

   Não altera nem apaga dados. No fim mostra `superutilizador = f`.
4. Definir no Coolify `APP_DB_USER=vh_app` e `APP_DB_PASSWORD=<a mesma palavra-passe>` (o `docker-compose.prod.yml` passa-os aos contentores `api` e `postgres`) e fazer novo *deploy* ou reiniciar a API.
5. Confirmar:
   - nos registos da API **não** aparece «AVISO: … superutilizador»;
   - `/api/health` responde `ok`;
   - o assistente responde a uma pergunta com dados.

**Voltar atrás:** retirar `APP_DB_USER`/`APP_DB_PASSWORD` do serviço `api` e reiniciar. A API volta a ligar-se com `POSTGRES_USER`, que como superutilizador continua a ler e escrever tudo; o papel `vh_app` pode ficar.
Se entretanto correrem migrações com `POSTGRES_USER`, os objetos novos ficam desse papel: voltar a correr o script antes de repor as variáveis.

### Sem compose (só `DATABASE_URL`)

Correr o script como acima e pôr o utilizador `vh_app` no `DATABASE_URL`. Em produção, `migrate.js` regista um aviso se a ligação for superutilizador.

## 8. Segundo fator: recuperar o acesso

Super Admin, Admin e Presidente têm de ter segundo fator (aplicação de autenticação, código por email ou passkey) para usar o backoffice. Quem usa o código por email e ainda acede ao email não precisa de recuperação: no início de sessão, «Receber código por email». Sem email nem aplicação, por ordem:

1. **Código de recuperação.** No início de sessão, «Usar um código de recuperação». Cada código funciona uma vez; no Perfil, «Gerar novos códigos de recuperação» substitui todos.
2. **Outro Super Admin.** Em Utilizadores, «Repor segundo fator» na conta da pessoa (confirmar a identidade antes, por exemplo por telefone). Apaga a aplicação e os códigos, termina as sessões e fica no histórico (`USER_TWO_FACTOR_RESET`). No acesso seguinte com palavra-passe, a pessoa volta a configurar o segundo fator. Ninguém repõe o da própria conta.
3. **Último Super Admin, sem códigos.** Só no servidor, com acesso à base de dados (o mesmo nível de confiança de quem tem os *backups*). Trocar o email pelo da conta:

   ```sql
   BEGIN;
   DELETE FROM "twoFactor" WHERE "userId" = (SELECT id FROM "user" WHERE email = 'conta@exemplo.pt');
   UPDATE "user" SET "twoFactorEnabled" = false WHERE email = 'conta@exemplo.pt';
   DELETE FROM "session" WHERE "userId" = (SELECT id FROM "user" WHERE email = 'conta@exemplo.pt');
   COMMIT;
   ```

   Correr no contentor `postgres` com `psql` (papel `vh_app` ou `POSTGRES_USER`). Depois, entrar com a palavra-passe e configurar o segundo fator de novo. Esta via não fica no `AuditLog`: anotar a data e o motivo no registo de operação do clube.

## 9. Bucket privado: mover ficheiros antigos

Fotografias de atletas (`members/`), CV (`cvs/`) e documentos do assistente (`assistant-docs/`) vivem em `S3_PRIVATE_BUCKET`. Numa base nova não há nada a fazer: a API cria o *bucket* em desenvolvimento e na CI (Garage) e grava lá os ficheiros novos. Em produção (R2), criar o *bucket* na consola, sem acesso público.

Com Garage, o *bucket* criado pela API fica só com um alias local à chave S3. O *preflight* CORS do browser não leva a chave, não encontra o *bucket* e o upload falha com «Failed to fetch». Com `GARAGE_ADMIN_URL` e `GARAGE_ADMIN_TOKEN` definidos (ver `.env.example`), a API dá-lhe um alias global ao arrancar. Sem eles, fazer à mão uma vez:

```sh
docker compose exec garage /garage -c /etc/garage/garage.toml bucket list
docker compose exec garage /garage -c /etc/garage/garage.toml bucket alias <id do vh-private> vh-private
```

Num servidor que já tinha ficheiros destas pastas no bucket público (`S3_BUCKET`), depois do *deploy*:

1. Definir `S3_PRIVATE_BUCKET` e reiniciar a API.
2. Simular, no contentor da API:

   ```sh
   docker compose exec api node dist/media/move-private-objects.cli.js --dry-run
   ```

   Lista o que seria movido e não altera nada.
3. Mover:

   ```sh
   docker compose exec api node dist/media/move-private-objects.cli.js
   ```

   Para cada objeto: copia para o *bucket* privado, confirma o tamanho e só depois o apaga do público. Um objeto que já esteja no privado com o mesmo tamanho não é copiado de novo. Pode correr-se mais de uma vez (a segunda vez não encontra nada). Termina com código 1 se algum objeto falhar; esses ficam no público e o script pode ser repetido.
4. Confirmar no backoffice que as fotografias dos atletas e os CV aparecem.

As chaves guardadas na base (`Member.photoKey`, `Person.cvPdfKey`, `AssistantDocument.storageKey`) não mudam: a API escolhe o *bucket* pela pasta. Entre o *deploy* e o passo 3, as fotografias antigas não aparecem no backoffice (aparecem as iniciais); nada se perde.
