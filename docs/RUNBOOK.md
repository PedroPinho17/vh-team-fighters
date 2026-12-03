# RUNBOOK — VH Team Fighters

Operação do site + CMS sem credenciais neste documento.

## Ambientes

| Serviço | Local | Produção (Coolify) |
|---------|--------|-------------------|
| Web | `:3000` | domínio público |
| API | `:3001` (só via proxy em prod) | mesmo domínio `/api` — **não publicar 3001** |
| Postgres | `127.0.0.1:5435` | serviço gerido |
| Redis | `127.0.0.1:6382` | serviço gerido |
| Object storage | Garage perfil `local` (S3 `:3900`, web `:3902`) | S3/R2 HTTPS (URL público sem `/bucket`) |
| Mail | Mailpit perfil `local` | SMTP real (ex. Resend) |

## Arranque local

```bash
cp .env.example .env
# Preencher: ADMIN_PASSWORD (≥12), ENROLLMENT_NOTIFY_TO (email real do cliente), BETTER_AUTH_SECRET
# Gerar chaves Garage (não usar valores de exemplo em produção):
#   S3_ACCESS_KEY=GK$(openssl rand -hex 15)
#   S3_SECRET_KEY=$(openssl rand -hex 32)
#   GARAGE_RPC_SECRET=$(openssl rand -hex 32)
pnpm install
pnpm docker:up         # usa COMPOSE_PROFILES=local (Postgres, Redis, Garage, Mailpit)
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Health: `GET /api/health` · Ready (inclui S3): `GET /api/ready`

### Media (upload e URLs públicas)

- Upload: a API gera URLs pré-assinados **sem** checksum CRC32 vazio (`requestChecksumCalculation: WHEN_REQUIRED`) e com `content-type` assinado (`signableHeaders`), para o PUT não poder mudar o tipo (ex. `text/html`).
- Local (Garage): `S3_PUBLIC_URL` / `NEXT_PUBLIC_S3_PUBLIC_URL` = `http://vh-media.web.garage.localhost:3902` (endpoint web, GET anónimo). A API chama `PutBucketWebsite` + CORS no arranque.
- Produção (R2): URL público `https://pub-….r2.dev` ou domínio custom — **sem** `/vh-media/` no caminho. CORS no bucket R2 para a origem do site. `S3_CORS_ORIGINS` é **obrigatório** em produção (lista de origens HTTPS do site; não usar `*`).
- Pastas/tipos no presign: só `image/jpeg|png|webp` e pastas `uploads|gallery|people|posts|events|branding|home`.

#### Alias global do bucket no Garage

O website do Garage só serve buckets com **alias global**. O compose local usa `--default-bucket`, que já cria esse alias. Se criares o bucket só via `CreateBucket` da API (ou `aws s3 mb`) num Garage “limpo”, o website responde 404 até criares o alias:

```bash
# Dentro do contentor / CLI do cluster (substituir <bucket-id> por garage bucket list):
garage bucket alias assign <bucket-id> global vh-media
garage bucket website --allow vh-media
```


Em produção recomenda-se **R2** (ou S3) com URL público — evita esta particularidade do Garage.

### Reset local após migração Prisma → TypeORM

Em desenvolvimento, a forma mais simples de alinhar o schema é recriar o volume Postgres e voltar a migrar/seed:

```bash
pnpm docker:down
docker volume rm vh-team-fighters_postgres_data 2>/dev/null || true
pnpm docker:up
pnpm db:deploy
pnpm db:seed
```

### Produção: baseline de uma base Prisma existente

A migração TypeORM `InitialSchema1764750000000` detecta uma base criada pelo Prisma
(tabela `"user"` já existe) e, em vez de criar o schema, faz **baseline**:

- não executa `CREATE TYPE` / `CREATE TABLE`;
- define `DEFAULT CURRENT_TIMESTAMP` em `"updatedAt"` nas 12 tabelas (o Prisma não tinha default
  nessa coluna e o TypeORM depende dele nos `INSERT`);
- fica registada na tabela `migrations` do TypeORM como aplicada.

Procedimento:

1. **Backup** antes do deploy (ver «Backups»): `pg_dump "$PG_URL" -Fc --no-owner --no-acl -f backups/pre-typeorm.dump`.
2. Confirmar que a base está no estado final do Prisma (todas as migrações aplicadas):
   ```sql
   SELECT migration_name, finished_at, rolled_back_at
   FROM "_prisma_migrations" ORDER BY started_at;
   ```
   A última deve ser `20261007121000_auth_gdpr_defaults`, com `finished_at` preenchido e sem `rolled_back_at`.
   Se faltar alguma, aplicá-la **antes** de fazer deploy desta versão (a partir do commit anterior à migração para TypeORM).
3. Recomendado: testar primeiro contra um restauro do dump numa base descartável
   (`DATABASE_URL=… pnpm db:deploy`) e confirmar `Applied migration: InitialSchema1764750000000`.
4. Fazer deploy da API. O entrypoint corre `node dist/migrate.js` antes de arrancar.
5. Verificar:
   ```sql
   SELECT name FROM migrations;                       -- InitialSchema1764750000000
   SELECT column_default FROM information_schema.columns
   WHERE table_name = 'Enrollment' AND column_name = 'updatedAt';  -- CURRENT_TIMESTAMP
   ```
   e `GET /api/ready` → 200, login admin, criar/editar um conteúdo de teste.

A tabela `_prisma_migrations` deixa de ser usada; pode ser removida depois de validado o deploy.

A migração seguinte, `CredentialAccountIdIsUserId1764800000000`, corrige as contas email/password
(`account.providerId = 'credential'`) para `accountId = userId`. O Better Auth ≥1.7 só aceita esse formato;
contas criadas pelo seed antigo (`accountId = email`) ficariam sem login (`INVALID_EMAIL_OR_PASSWORD`).
Verificar após o deploy:

```sql
SELECT count(*) FROM account WHERE "providerId" = 'credential' AND "accountId" <> "userId";  -- 0
```

Fuso horário: API, migrações e seed correm com `TZ=UTC` (colunas `timestamp` sem fuso, como no Prisma).

### ⚠️ Não correr `pnpm db:seed` em produção sem intenção

O seed **não** é só aditivo. Em cada execução:

- **repõe a password do admin** (`ADMIN_EMAIL`) para `ADMIN_PASSWORD`, promove a `SUPER_ADMIN` e força `mustChangePassword=true`
  (o admin é obrigado a trocar a password no próximo acesso);
- **sobrescreve as definições de contacto** (morada, telefone, email, redes sociais, horário) com os valores do seed.

Conteúdo (home, pessoas, horários, eventos, posts) só é criado se a tabela estiver vazia.
Em produção, correr o seed apenas no primeiro arranque ou para recuperar o acesso admin, sabendo que o contacto será reposto.

## Auth e papéis

- Registo público **desactivado** (`disableSignUp`).
- Contas admin só via seed / processo interno.
- Papéis: `SUPER_ADMIN` (sistema + módulos), `ADMIN` (clube + conteúdo), `EDITOR` (conteúdo), `NONE` (sem backoffice).
- O seed promove `ADMIN_EMAIL` a `SUPER_ADMIN` com `mustChangePassword=true`.
- Feature flags: tabela `ModuleFlag` + `/admin/modulos` (só Super Admin). Defaults: `enrollments` / `events` / `news` / `gallery` activos; restantes futuros desactivados.
- A nova password não pode ser igual à actual; após a troca, iniciar sessão de novo.

## Proxy e porta 3001

Em produção a API **não** deve ser publicada directamente na Internet.
O Traefik/Coolify fala com a API na rede interna; o browser só usa o domínio público (`/api` → API).

Com `trust proxy`, se a porta 3001 estiver exposta sem proxy, `X-Forwarded-For` volta a ser falsificável e o rate limit de inscrições deixa de ser fiável.

## Email de inscrições

`ENROLLMENT_NOTIFY_TO` tem de ser o email real confirmado com o cliente.
O `.env.example` deixa o campo vazio de propósito — em `NODE_ENV=production` a API recusa arrancar sem um endereço válido (não `.local` / `example.com`).

Teste real (após configurar Resend ou Brevo no `.env`):

1. Preencher `SMTP_*` e `ENROLLMENT_NOTIFY_TO`.
2. Submeter uma inscrição no site.
3. Confirmar o email «Nova inscrição» na caixa do cliente (e na UI do Resend).

## Backups

### Postgres (script)

```bash
# Dump comprimido local (usa DATABASE_URL; remove ?schema= automaticamente)
DATABASE_URL='postgresql://vh:vhsecret@127.0.0.1:5435/vh_team' bash scripts/backup-db.sh

# Opcional: enviar para R2/Garage (AWS CLI + endpoint S3-compatível)
BACKUP_UPLOAD=1 \
  S3_ENDPOINT="$S3_ENDPOINT" S3_BUCKET="$S3_BUCKET" \
  S3_ACCESS_KEY="$S3_ACCESS_KEY" S3_SECRET_KEY="$S3_SECRET_KEY" \
  S3_REGION="${S3_REGION:-auto}" \
  bash scripts/backup-db.sh
```

Alternativa manual:

```bash
pg_dump "$DATABASE_URL" -Fc --no-owner --no-acl -f "backups/vh-$(date +%Y%m%d).dump"
```

Restauro: `pg_restore -d "$DATABASE_URL" --clean --if-exists --no-owner --no-acl ficheiro.dump`

### Bucket S3

Usar a ferramenta do fornecedor (AWS CLI, rclone, consola R2) para sync periódico do bucket `S3_BUCKET`. Manter cópias fora do volume de produção.

## RGPD (inscrições)

- Página pública: `/privacidade`
- Consentimento obrigatório no formulário
- Admin: export JSON e apagar/anonimizar em Inscrições
- Conservação típica: até 24 meses (ver política)

## Protecção do `main`

Ruleset: https://github.com/PedroPinho17/VHTEAMFIGHTERS/settings/rules

Confirmar **Enforcement status = Active** e checks obrigatórios:

- `audit` · `test` · `docker` · `compose-smoke`

Também: require PR before merging, block force pushes, restrict deletions.
Sem Active, o merge com CI vermelho volta a ser possível.

## Incidentes

| Sintoma | Verificar |
|---------|-----------|
| API não arranca em prod | `DATABASE_URL`, `BETTER_AUTH_SECRET`, SMTP, `ENROLLMENT_NOTIFY_TO`, S3 HTTPS |
| API não arranca (migração falha) | ver «Produção: baseline de uma base Prisma existente» |
| `/api/ready` 503 | Postgres, Redis, bucket S3/Garage |
| Spam em inscrições | rate limit (5/15min/IP), honeypot; considerar Turnstile |
| Login falha | cookies same-origin (proxy `/api` → API), `BETTER_AUTH_URL` |
| Avisos de inscrição em falta | `ENROLLMENT_NOTIFY_TO` real + SMTP/Resend |
| Upload 400 InvalidDigest | checksum SDK — confirmar `WHEN_REQUIRED` no `S3Client` |
| Imagens 403/404 | Garage: website `:3902` + CORS; R2: URL público sem `/bucket` + CORS |
