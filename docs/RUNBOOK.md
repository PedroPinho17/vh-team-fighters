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
- Local em desenvolvimento (`pnpm dev`): o site mostra estas imagens em `/media/<key>` e a rota do Next pede-as ao Garage em `127.0.0.1:3902` com o cabeçalho `Host` do bucket. Assim o browser e o otimizador de imagens do Next (que corre em Node e não resolve `*.localhost`) usam um endereço que funciona. Não é preciso editar o ficheiro `hosts`. URLs completos antigos guardados na base de dados com este host também passam por `/media`. Em builds de produção a rota responde 404 e os URLs ficam iguais aos de hoje.
- Apagar media: remover um registo de media na app **não** apaga o objeto no S3/Garage (nem no R2) — fica órfão no bucket. Limpeza dos órfãos fica para mais tarde (script/lifecycle rule).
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

#### Imagens não aparecem em dev

1. Garage a correr: `pnpm docker:up` (perfil `local`) e porta `127.0.0.1:3902` livre.
2. `NEXT_PUBLIC_S3_PUBLIC_URL` no `.env` igual ao do `.env.example` (`http://vh-media.web.garage.localhost:3902`). A rota `/media` só está ativa com este host e fora de produção.
3. Abrir `http://127.0.0.1:3000/media/<key>` (a key aparece no backoffice): 200 = Garage serve o ficheiro; 404 = o objeto ou o alias global do bucket não existe (ver acima); 502 = o Garage não responde.
4. Reiniciar `pnpm dev` depois de mudar o `.env` (as variáveis `NEXT_PUBLIC_*` são lidas no arranque).

Não é preciso editar o ficheiro `hosts`.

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

### Hero — ponto focal da imagem

Em **Admin → Página inicial → Hero**, o select «Zona da imagem a mostrar» grava `SiteHome.heroImagePosition` (CSS `background-position`: keywords como `top` / `top left`, ou `x% y%` com 0–100). Por omissão usa `center`. Migração: `HeroImagePosition1766000000000`.

### Mapa (home + /contactos)

Configuração em **Admin → Contactos** (`mapEmbedUrl`):

1. **Opcional.** Sem URL, o site gera um embed gratuito a partir da **morada**:
   `https://www.google.com/maps?q=<morada>&output=embed` (sem chave de API).
2. Para um embed oficial: Google Maps → Partilhar → Incorporar um mapa → copiar só o `src` do iframe
   (`https://www.google.com/maps/embed…`). Se colares o iframe inteiro, o admin extrai o `src`.
3. Precedência pública: URL CMS válido → embed da morada → link externo “Ver no mapa” → nada.
4. Home e `/contactos` usam `LazyMap` (click-to-load). CSP `frame-src` permite `https://www.google.com`.

### ⚠️ Não correr `pnpm db:seed` em produção sem intenção

O seed **não** é só aditivo. Em cada execução:

- **repõe a password do admin** (`ADMIN_EMAIL`) para `ADMIN_PASSWORD`, promove a `SUPER_ADMIN` e força `mustChangePassword=true`
  (o admin é obrigado a trocar a password no próximo acesso);
- **sobrescreve as definições de contacto** (morada, telefone, email, redes sociais, horário) com os valores do seed.

Conteúdo (home, pessoas, horários, eventos, posts) só é criado se a tabela estiver vazia.
Em produção, correr o seed apenas no primeiro arranque ou para recuperar o acesso admin, sabendo que o contacto será reposto.

## App instalável (PWA) e notificações no dispositivo

- **Instalação (só a área de administração):** o manifest (`apps/web/src/lib/pwa/manifest.ts`, servido em `/admin/manifest.webmanifest`) só é ligado pelo layout de `/admin`: «VH Team Fighters» / «VHTF», abre em `/admin`, âmbito `/admin`, ecrã inteiro. O site público não oferece instalação. «Instalar aplicação» aparece na barra lateral do backoffice só quando o browser dispara `beforeinstallprompt`. Ícones em `apps/web/public/icons/` (192, 512, maskable) e `apple-touch-icon.png`.
- **Service worker** (`apps/web/public/sw.js`, escrito à mão): ficheiros estáticos (`/_next/static`, ícones, letra) ficam em cache; `/api`, `/api/auth`, `/admin` e `/media` vão sempre à rede e **nunca** ficam em cache (dados pessoais / RGPD). Sem rede, as páginas mostram `/offline` («Sem ligação à internet», botão «Tentar novamente»).
- **Atualizações:** cada versão nova do `sw.js` muda `CACHE_VERSION`; as caches antigas apagam-se ao ativar. A versão nova só entra quando o utilizador carrega em «Atualizar» na faixa «Nova versão disponível».
- **Só em produção:** o service worker regista-se em builds de produção. Para testar localmente: `NEXT_PUBLIC_ENABLE_SW_DEV=true` em `apps/web/.env.local` (o `next dev` só lê os `.env*` da pasta `apps/web`, não o `.env` da raiz) e reiniciar o `pnpm dev` (em `http://127.0.0.1:3000`). Para o desligar: DevTools › Application › Service workers › Unregister.

### Notificações no dispositivo (Web Push)

- Só para quem entra no backoffice (SUPER_ADMIN, ADMIN, EDITOR): os atletas não têm conta. No perfil (`/admin/perfil`), «Notificações no dispositivo» pede a permissão ao browser **só quando o utilizador liga o interruptor**, nunca ao abrir a página. «Enviar teste» manda uma notificação para os próprios dispositivos.
- «Enviar notificação» ganha a opção extra «Notificação na app» quando há pelo menos uma pessoa cujo email de contacto (do atleta ou do encarregado) é o de um utilizador com dispositivo. Os envios passam pela fila BullMQ `push-notifications`; dispositivos que respondem 404/410 são apagados.
- **Chaves VAPID** (gratuitas, geradas localmente):

  ```bash
  pnpm vapid:generate   # imprime VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT
  ```

  Copiar as três linhas para o `.env` (local) ou para as variáveis da API no Coolify e reiniciar a API. `VAPID_SUBJECT` tem de ser `mailto:` com um email do clube. Sem as três chaves a funcionalidade fica escondida e o resto da app funciona igual. Trocar as chaves invalida os dispositivos já ligados (cada pessoa volta a ligar no perfil).
- **iPhone / iPad:** o push só funciona com a app adicionada ao ecrã principal (Safari › Partilhar › Adicionar ao ecrã principal) e aberta a partir desse ícone (iOS 16.4 ou mais recente).
- **HTTPS:** em produção o push exige https. Localmente, `http://127.0.0.1:3000` conta como seguro para o browser (usar sempre 127.0.0.1).

## Instalar sem internet (`plugin/`)

A pasta `plugin/` guarda uma cópia local das dependências para instalar e arrancar o projeto sem ligação. Só `plugin/README.md` e `plugin/.gitkeep` vão para o git; a store e os `.tar` ficam fora (`.gitignore`).

| Comando | Quando | O que faz |
| --- | --- | --- |
| `pnpm plugin:sync` | Com internet, depois de mudar dependências ou imagens | `pnpm fetch` numa cópia temporária do lockfile para `plugin/pnpm-store` (com `--store-dir` na linha de comandos; o `.npmrc` e as instalações normais não mudam) e `docker save` de cada imagem para `plugin/docker-images/` com `images.txt` (`nome:tag@digest`); mostra o tamanho total. `--pull` atualiza as imagens |
| `pnpm plugin:check` | Antes de ficar sem rede | Instalação de teste `pnpm install --offline` numa pasta temporária e verificação dos `.tar`, do `images.txt` e das imagens carregadas no Docker; código 1 se faltar algo |
| `pnpm plugin:install-offline` | Sem internet | `pnpm install --offline --frozen-lockfile --store-dir ./plugin/pnpm-store` e `docker load` de cada `.tar`. Parar o `pnpm dev` antes; se o `node_modules` veio da store global, repetir com `--purge` |

Limites: a store só tem os pacotes do sistema onde o `plugin:sync` correu (Windows x64 neste momento), e os `docker compose build` da API e do site precisam de internet (sem rede, usar `pnpm docker:up` + `pnpm dev`). Detalhes em [plugin/README.md](../plugin/README.md).

## Vários clubes a partir das imagens GHCR

Cada fusão no `main` corre `.github/workflows/publish-images.yml`, que publica duas imagens no GitHub Container Registry:

- `ghcr.io/<dono>/vh-team-fighters-api`
- `ghcr.io/<dono>/vh-team-fighters-web`

`<dono>` é o dono do repositório em minúsculas. Cada imagem tem as etiquetas `:latest` e `:sha-<commit>`. Também se pode publicar à mão em Actions → Publish images → Run workflow.

Cada clube é uma instalação própria (single-tenant): tem a sua base de dados, Redis, bucket e domínio, e usa as mesmas imagens.

1. No Coolify (ou noutro servidor na OVH), criar um projeto por clube com a API e o site a partir das imagens acima, e não a partir do Dockerfile. Fixar `:sha-<commit>` em produção; `:latest` serve para testes.
2. Definir as variáveis de cada clube na API e no site:
   - as habituais: `DATABASE_URL`, `REDIS_URL`, `BETTER_AUTH_*`, `S3_*`, `SMTP_*`, `WEBAUTHN_RP_ID`, etc.;
   - as da marca: `CLUB_NAME`, `CLUB_SHORT_NAME`, `CLUB_ASSOCIATION_NAME`, `CLUB_LOCATION`, `CLUB_ACCENT`, `CLUB_ACCENT_STRONG`, `CLUB_EMAIL_FROM_DEFAULT` e `CLUB_SITE_URL_EXAMPLE`.
3. As variáveis `CLUB_*` são lidas em cada pedido, por isso basta reiniciar o serviço para as aplicar, sem novo build. Sem elas, a instalação fica igual ao VH Team Fighters. O nome definido no backoffice (Definições › Geral) continua a ter prioridade sobre `CLUB_NAME` no site.
4. Para atualizar todos os clubes, fundir no `main`, esperar pelo workflow e mudar a etiqueta `:sha-<commit>` em cada projeto (ou fazer redeploy de `:latest`).

Limite: o Next.js grava as variáveis `NEXT_PUBLIC_*` (`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_S3_PUBLIC_URL`, `NEXT_PUBLIC_S3_BUCKET`) na imagem do site no momento do build. Mudá-las no Coolify não tem efeito.

- A imagem publicada usa as variáveis de repositório `WEB_NEXT_PUBLIC_APP_URL`, `WEB_NEXT_PUBLIC_API_URL`, `WEB_NEXT_PUBLIC_S3_PUBLIC_URL` e `WEB_NEXT_PUBLIC_S3_BUCKET` (Settings → Secrets and variables → Actions → Variables).
- Sem essas variáveis, usa os valores por omissão do Dockerfile.
- Um clube com outro domínio ou outro URL público de media precisa, por agora, de uma imagem do site construída com os seus `--build-arg`. A imagem da API serve todos os clubes.

## Auth e papéis

- Registo público **desativado** (`disableSignUp`).
- Contas admin só via seed / processo interno.
- Papéis: `SUPER_ADMIN` (sistema + módulos), `ADMIN` (clube + conteúdo), `EDITOR` (conteúdo), `NONE` (sem backoffice).
- Hierarquia: `NONE` < `EDITOR` < `ADMIN` < `SUPER_ADMIN`. Helpers: web `apps/web/src/lib/roles.ts` (`hasRoleAtLeast`, `isAdminOrAbove`); API `apps/api/src/auth/role-hierarchy.ts`. `RolesGuard` deixa `SUPER_ADMIN` passar qualquer `@Roles`.
- Sistema → Segurança (`/admin/security`): `ADMIN` e `SUPER_ADMIN` (gate `canManageSecurity` / `isAdminOrAbove`). Módulos continua só `SUPER_ADMIN` de propósito.
- O seed promove `ADMIN_EMAIL` a `SUPER_ADMIN` com `mustChangePassword=true`.
- Utilizadores: **Sistema → Utilizadores** (`/admin/utilizadores`, só `SUPER_ADMIN`; API `/api/admin/users*`). Cria contas com password temporária (`mustChangePassword=true`), enviada por email se `SMTP_HOST` estiver definido — caso contrário (ou se o envio falhar) é mostrada **uma única vez** no ecrã e nunca é registada em logs. Desativar põe `user.active=false` (o `AdminGuard` responde 403 «Conta desativada.»). Não se pode eliminar/despromover/desativar a própria conta nem o último Super Admin ativo. Se o utilizador tiver registos associados (`AuditLog.actorUserId`, `ContentTranslation.updatedBy`, `Payment.recordedByUserId`, `ModuleFlag.updatedBy`), «Eliminar» desativa e anonimiza (nome «Utilizador removido», `deleted-<id>@invalid.local`, papel `NONE`, sem sessões/passkeys/credenciais). Migração: `UserActive1766100000000`.
- Feature flags: tabela `ModuleFlag` + `/admin/modulos` (só Super Admin). A migração `RolesAndModuleFlags`
  cria os 12 módulos com os defaults: `enrollments` / `events` / `news` / `gallery` ativos; restantes futuros desativados.
  Módulos desativados: API pública responde 404, backoffice 403, e o site esconde a secção.

### Promover um Super Admin em produção

Em produção **não** usar o seed (repõe password e contactos). Promover o utilizador existente — só altera `role`:

```bash
# Dentro do contentor da API (Coolify → Terminal), em /app/packages/database:
node dist/promote-super-admin.js admin@cliente.pt

# Em desenvolvimento, a partir do repositório:
pnpm db:promote-super-admin admin@cliente.pt
```

Alternativa SQL equivalente:

```sql
UPDATE "user" SET role = 'SUPER_ADMIN', "updatedAt" = CURRENT_TIMESTAMP WHERE lower(email) = lower('admin@cliente.pt');
```

O papel é lido da base em cada pedido: basta recarregar o backoffice (não é preciso novo login).
- A nova password não pode ser igual à atual; após a troca, iniciar sessão de novo.

## Proxy e porta 3001

Em produção a API **não** deve ser publicada diretamente na Internet.
O Traefik/Coolify fala com a API na rede interna; o browser só usa o domínio público (`/api` → API).

Com `trust proxy`, se a porta 3001 estiver exposta sem proxy, `X-Forwarded-For` volta a ser falsificável e o rate limit de inscrições deixa de ser fiável.

## Email de inscrições

`ENROLLMENT_NOTIFY_TO` tem de ser o email real confirmado com o cliente.
O `.env.example` deixa o campo vazio de propósito — em `NODE_ENV=production` a API recusa arrancar sem um endereço válido (não `.local` / `example.com`).

Teste real (após configurar Resend ou Brevo no `.env`):

1. Preencher `SMTP_*` e `ENROLLMENT_NOTIFY_TO`.
2. Submeter uma inscrição no site.
3. Confirmar o email «Nova inscrição» na caixa do cliente (e na UI do Resend).

## Levar os dados de dev para outro PC

Cópia cifrada da base Postgres local e dos volumes Garage (imagens) entre dois PCs Windows com o mesmo compose. **Não** substitui backups de produção.

**RGPD / dados pessoais:** o ficheiro `.vhsnap` contém nomes, emails e telefones de atletas (e o resto da base de dev). Move-o só por um canal privado (ex. pen USB, partilha encriptada) e **apaga-o** depois de o restaurares no destino. Não o commits nem o envies por email aberto.

### PC de origem

```powershell
pnpm docker:up
pnpm dev:snapshot
# opcional: incluir o .env
# pnpm dev:snapshot --with-env
```

- Frase-passe: pedida duas vezes (sem eco), ou `$env:DEV_SNAPSHOT_PASSPHRASE="…"`.
- Saída: `.dev-snapshots/vh-dev-<YYYY-MM-DD-HHmm>.vhsnap` (pasta no `.gitignore`).
- O Garage para só o tempo do `tar` dos volumes e volta a arrancar sozinho; o `pnpm dev` pode ficar a correr.

### PC de destino

```powershell
pnpm docker:up
pnpm dev:restore .dev-snapshots\vh-dev-AAAA-MM-DD-HHmm.vhsnap
# ou sem confirmação interactiva:
# pnpm dev:restore .\ficheiro.vhsnap --yes
# se o snapshot trouxe .env e quiseres substituir o actual (fica .env.bak):
# pnpm dev:restore .\ficheiro.vhsnap --yes --overwrite-env
```

No fim corre `pnpm db:migrate` automaticamente e imprime o resumo. Depois: `pnpm dev`.

### Resolução de problemas

| Sintoma | O que fazer |
|---------|-------------|
| «Docker não está a correr» / stack incompleta | Arrancar Docker Desktop e `pnpm docker:up` |
| «frase-passe errada ou ficheiro adulterado» | Confirmar a frase-passe; o ficheiro não pode ter sido cortado na cópia |
| Porta 5435 ocupada / «não é o Postgres local» | Só restaura em `127.0.0.1:5435` (compose local). Liberta a porta ou para o Postgres errado |
| Imagens em falta após restore | Confirmar Garage em `127.0.0.1:3902`; abrir `/media/<key>`; se necessário `pnpm docker:up` de novo |
| `UNABLE_TO_VERIFY_LEAF_SIGNATURE` no shell | `$env:NODE_OPTIONS="--use-system-ca"` só nessa sessão |

## Backups

### Postgres (script)

`scripts/backup-db.sh` gera um dump **formato custom** (`pg_dump -Fc`, já comprimido) em `backups/`
(ou `BACKUP_DIR`), com permissões `600` (`umask 077`). O ficheiro só aparece quando o dump termina
sem erros (escreve em `.partial` e faz `mv` no fim). A password nunca vai na linha de comandos:
o script cria um `.pgpass` temporário (`600`), apagado no fim.

**Cliente Postgres 16.** O `pg_dump` tem de ser da mesma versão major do servidor (16). Um cliente mais
novo (ex. 18) gera dumps que o servidor 16 recusa no restauro (`transaction_timeout`). O script aborta se
as versões não coincidirem (`BACKUP_PG_MAJOR`, por omissão `16`). Sem cliente 16 instalado:
`docker run --rm --network host -e DATABASE_URL -v "$PWD:/w" -w /w postgres:16-alpine sh -c 'apk add -q bash nodejs && bash scripts/backup-db.sh'`.

```bash
# Dump local
DATABASE_URL='postgresql://vh:vhsecret@127.0.0.1:5435/vh_team' bash scripts/backup-db.sh
```

#### ⚠️ Upload só para um bucket **privado** dedicado

O dump contém hashes de passwords, sessões, passkeys e dados pessoais das inscrições.
**Nunca** o enviar para o bucket de media (`S3_BUCKET`): esse bucket é público (R2 public URL / website Garage).

O upload exige um bucket privado e credenciais próprias, sem fallback para as variáveis de media.
O script aborta se `BACKUP_S3_BUCKET` estiver vazio ou for igual a `S3_BUCKET`.

| Variável | Descrição |
|----------|-----------|
| `BACKUP_S3_BUCKET` | bucket **privado** (sem acesso público, sem domínio público) |
| `BACKUP_S3_ENDPOINT` | endpoint S3 (R2: `https://<account>.r2.cloudflarestorage.com`) |
| `BACKUP_S3_ACCESS_KEY_ID` / `BACKUP_S3_SECRET_ACCESS_KEY` | token com permissão **só** nesse bucket |
| `BACKUP_S3_REGION` | opcional (R2: `auto`) |
| `BACKUP_S3_PREFIX` | opcional, por omissão `db` |

```bash
BACKUP_UPLOAD=1 \
  BACKUP_S3_BUCKET=vh-backups \
  BACKUP_S3_ENDPOINT="https://<account>.r2.cloudflarestorage.com" \
  BACKUP_S3_ACCESS_KEY_ID="…" BACKUP_S3_SECRET_ACCESS_KEY="…" BACKUP_S3_REGION=auto \
  DATABASE_URL="…" bash scripts/backup-db.sh
```

**Encriptação (recomendada antes do upload).** Com `BACKUP_AGE_RECIPIENT=age1…` (ou
`BACKUP_GPG_RECIPIENT=<key id>`) o dump é encriptado antes de sair da máquina (`.dump.age` / `.dump.gpg`).
Guardar a chave privada fora do servidor e do bucket.

#### Restauro

```bash
# (se encriptado) age --decrypt -i chave.txt -o vh_team_….dump vh_team_….dump.age
pg_restore -d "$DATABASE_URL" --clean --if-exists --no-owner --no-acl vh_team_….dump
```

Usar `pg_restore` 16 (mesma regra de versão). Testar o restauro periodicamente numa base descartável.

### Bucket S3

Usar a ferramenta do fornecedor (AWS CLI, rclone, consola R2) para sync periódico dos buckets `S3_BUCKET` e `S3_PRIVATE_BUCKET` (o privado tem fotografias de atletas e CV: a cópia também tem de ser privada). Manter cópias fora do volume de produção.

## RGPD (inscrições)

- Página pública: `/privacidade`
- Consentimento obrigatório no formulário
- Admin: export JSON e apagar/anonimizar em Inscrições
- Admin pode criar (consentimento confirmado manualmente), editar contacto e eliminar inscrições; eliminar é bloqueado (409) se já houver atleta/sócio criado a partir dela — usar a eliminação RGPD
- Conservação típica: até 24 meses (ver política)

## Traduções e i18n

O português é o original; EN, ES e FR vivem na tabela `ContentTranslation` (chave: tipo, id, campo, idioma; `source` = `deepl` ou `manual`; `sourceHash` = SHA-256 do texto PT). O site público escolhe: manual, DeepL ainda atual, DeepL ao vivo, português. Requer `DEEPL_API_KEY` na API (sem ela o site fica em português e o admin avisa).

- **Site público**: o DeepL tem 2,5 s de orçamento e nenhuma repetição. Se demorar ou falhar, a página sai em português (log `warn` + breadcrumb Sentry) e a tradução é guardada em segundo plano.
- **Admin**: «Gerar com DeepL» e «Traduzir tudo» usam timeout longo e uma repetição. Uma tradução manual nunca é substituída sem confirmação (`overwriteManual`). «Repor automática» é um único pedido (`DELETE /api/admin/translations?regenerate=true`): se o DeepL não responder, a manual fica removida e a página mostra português até gerar de novo.
- **Apagar conteúdo** apaga também as suas traduções (posts, eventos, pessoas, FAQ, marcos, modalidades, planos apagados de vez, publicações da associação, galeria) e invalida as caches públicas.

### Job `content-translation-refresh` (traduções desatualizadas)

Depois de guardar o português de um conteúdo, as traduções `deepl` desse conteúdo cujo texto mudou são refeitas em segundo plano. As `manual` nunca são tocadas (ficam «Desatualizada» até alguém as rever).

| Item | Valor |
|------|-------|
| Fila BullMQ | `content-translation-refresh` (mesmo Redis do resto) |
| `jobId` | `<entityType>-<entityId>`. O BullMQ não aceita `:` em ids, por isso o separador é `-`. Enquanto um job para o par estiver à espera, novos saves são ignorados (dedupe). |
| Debounce | 5 s (`delay`), para que vários saves seguidos virem um só job que lê o português mais recente |
| Tentativas | 3, com backoff exponencial a partir de 10 s; cada idioma é guardado antes de repetir o que falhou |
| Sem `DEEPL_API_KEY` | não agenda nada |
| Escrita | um `UPDATE ... FROM (VALUES ...)` com `source = 'deepl'`, para nunca pisar uma tradução manual gravada entretanto |

Quem altera conteúdo traduzível chama `ContentTranslationsService.enqueueStaleDeeplRefresh(tipo, id)` (já feito em posts, eventos, pessoas, FAQ, galeria, associação, modalidades, planos, home, definições, páginas e história). Para um conteúdo novo: adicionar o tipo ao registo em `@vh/shared`, importar `ContentTranslationsModule` e chamar o método depois do `save`.

Diagnóstico: um job falhado fica nas últimas 100 falhas da fila (`removeOnFail: 100`); a lista `/admin/traducoes` mostra o que continua «Desatualizada» ou «Em falta» (paginada, 100 por página).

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
| Imagens 500 em `/_next/image` em dev (`ENOTFOUND …garage.localhost`) | ver «Imagens não aparecem em dev» |
