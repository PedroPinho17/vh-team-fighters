<div align="center">

<img src="apps/web/public/logo.png" alt="VH Team Fighters" width="120" />

# VH Team Fighters

**Site institucional e CMS para a equipa de kickboxing VH Team Fighters.**

[![CI](https://github.com/PedroPinho17/vh-team-fighters/actions/workflows/ci.yml/badge.svg)](https://github.com/PedroPinho17/vh-team-fighters/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-TypeORM-4169E1?logo=postgresql&logoColor=white)

</div>

---

## Índice

- [Sobre o projeto](#sobre-o-projeto)
- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Arquitetura](#arquitetura)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Começar](#começar)
- [Scripts](#scripts)
- [Testes e qualidade](#testes-e-qualidade)
- [Segurança e RGPD](#segurança-e-rgpd)
- [Deploy](#deploy)
- [Documentação](#documentação)
- [Documentação de engenharia](#documentação-de-engenharia)
- [Autor](#autor)

---

## Sobre o projeto

O **VH Team Fighters** é uma plataforma web completa para um clube de kickboxing. Tem duas partes:

- **Site público**: apresenta a equipa, os horários, os eventos e as notícias, e recebe inscrições de novos atletas.
- **Backoffice (admin)**: a equipa gere todo o conteúdo do site sem tocar em código.

O projeto está organizado como **monorepo** (pnpm workspaces + Turborepo). Frontend, API e camada de dados estão separados e partilham tipos entre si.

## Funcionalidades

### Site público

| Página | Descrição |
| --- | --- |
| `/` | Página inicial editável pelo admin |
| `/lutadores` | Perfis dos atletas |
| `/coaches` | Equipa técnica |
| `/horarios` | Horário semanal de treinos |
| `/eventos` | Lista e detalhe de eventos e competições |
| `/noticias` | Blog e notícias com página de detalhe por *slug* |
| `/galeria` | Galeria de fotografias |
| `/contactos` | Contactos e formulário de inscrição |
| `/privacidade` | Política de privacidade (RGPD) |

### Backoffice (`/admin`)

- Gestão de **página inicial, pessoas (lutadores e coaches), horários, eventos, notícias e galeria**
- Gestão de **inscrições**, com estados e notificação por email
- Configuração de **contactos**
- **Upload de media** para armazenamento S3-compatível (URLs pré-assinados)
- **Segurança da conta**: autenticação com password e **passkeys** (WebAuthn), com troca de password obrigatória no primeiro login
- **Perfis de acesso**: `ADMIN`, `EDITOR` e `NONE` (sem acesso ao backoffice)

## Stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | [Next.js 15](https://nextjs.org/) (App Router), React 19, Tailwind CSS 4, lucide-react |
| API | [NestJS 11](https://nestjs.com/), class-validator, Helmet |
| Autenticação | [Better Auth](https://www.better-auth.com/) + passkeys |
| Base de dados | PostgreSQL + [TypeORM](https://typeorm.io/) (`pg`); Better Auth em `pg.Pool` nativo |
| Filas e cache | Redis + [BullMQ](https://docs.bullmq.io/) (emails de inscrição, rate limiting) |
| Media | S3-compatível: Garage (local) / Cloudflare R2 (produção) |
| Email | Nodemailer (SMTP), com Mailpit em desenvolvimento |
| Observabilidade | Sentry (opcional, ativado via DSN) |
| Infraestrutura | Docker, Docker Compose, Coolify |
| CI | GitHub Actions |

## Arquitetura

```text
                    ┌────────────────────────────┐
  Browser  ───────▶ │  Reverse proxy (domínio)   │
                    └─────────────┬──────────────┘
                     /            │           /api
                     ▼            │            ▼
            ┌──────────────┐      │    ┌──────────────┐
            │  apps/web    │──────┘──▶ │  apps/api    │  (rede interna)
            │  Next.js     │  proxy    │  NestJS      │
            │  :3000       │  /api     │  :3001       │
            └──────────────┘           └──────┬───────┘
                                              │
                    ┌─────────────────┬───────┴────────┬──────────────┐
                    ▼                 ▼                ▼              ▼
               PostgreSQL           Redis           S3 / R2         SMTP
               (TypeORM)          (BullMQ)          (media)        (emails)
```

- O browser comunica sempre com o **mesmo domínio**. O Next.js encaminha `/api` para a API NestJS, o que mantém os cookies de sessão *same-site*.
- A API **nunca é exposta diretamente** à Internet.

## Estrutura do repositório

```text
vh-team-fighters/
├── apps/
│   ├── web/              # Next.js: site público + backoffice
│   └── api/              # NestJS: API REST, auth, filas, media
├── packages/
│   ├── database/         # TypeORM: entities, migrações e seed
│   └── shared/           # Tipos e utilitários partilhados
├── docker/               # Entrypoints, config Garage e notas Coolify
├── docs/
│   └── RUNBOOK.md        # Operação, backups e procedimentos
├── scripts/              # env-sync, smoke-check, vapid:generate e plugin:*
├── plugin/               # Cópia offline das dependências (só o README vai para o git)
├── docker-compose.yml    # Serviços locais (Postgres, Redis, Garage, Mailpit)
├── turbo.json
└── pnpm-workspace.yaml
```

## Começar

### Pré-requisitos

- [Node.js 22](https://nodejs.org/)
- [pnpm 9](https://pnpm.io/) (`corepack enable`)
- [Docker](https://www.docker.com/) + Docker Compose

### Instalação

```bash
# 1. Clonar o repositório
git clone https://github.com/PedroPinho17/vh-team-fighters.git
cd vh-team-fighters

# 2. Instalar dependências
pnpm install

# 3. Configurar variáveis de ambiente
cp .env.example .env
# Preencher pelo menos: ADMIN_EMAIL, ADMIN_PASSWORD (≥ 12 caracteres),
# BETTER_AUTH_SECRET (≥ 32 caracteres) e ENROLLMENT_NOTIFY_TO

# 4. Levantar serviços locais (Postgres, Redis, Garage S3, Mailpit)
pnpm docker:up

# 5. Preparar a base de dados
pnpm db:migrate
pnpm db:seed

# 6. Arrancar em modo de desenvolvimento
pnpm dev
```

Para copiar a base e as imagens de desenvolvimento entre PCs: `pnpm dev:snapshot` / `pnpm dev:restore` (ver [RUNBOOK — Levar os dados de dev para outro PC](docs/RUNBOOK.md#levar-os-dados-de-dev-para-outro-pc)).

> **Nota:** não existem credenciais por omissão no repositório. O utilizador admin é criado pelo seed com os valores de `ADMIN_EMAIL` e `ADMIN_PASSWORD` definidos no teu `.env`.

> **Imagens em desenvolvimento:** não é preciso editar o ficheiro `hosts`. Com `pnpm dev`, o site serve as imagens do Garage local a partir de `/media/...` (o Next encaminha para `127.0.0.1:3902`). Se as imagens não aparecerem, ver «Imagens não aparecem em dev» no [RUNBOOK](docs/RUNBOOK.md).

### Sem internet

Com internet, `pnpm plugin:sync` guarda em `plugin/` todos os pacotes do `pnpm-lock.yaml` e as imagens Docker do projeto. Mais tarde, sem rede, `pnpm plugin:install-offline` instala tudo a partir daí. Ver [plugin/README.md](plugin/README.md) e o [RUNBOOK](docs/RUNBOOK.md).

### Endereços locais

| Serviço | URL |
| --- | --- |
| Site | http://localhost:3000 |
| Backoffice | http://localhost:3000/admin/login |
| API (health / ready) | http://localhost:3001/api/health · `/api/ready` |
| Mailpit (emails) | http://localhost:8025 |
| Garage S3 (API / web) | `:3900` / `:3902` |
| PostgreSQL | `127.0.0.1:5435` |
| Redis | `127.0.0.1:6382` |

Os serviços de infraestrutura ficam ligados só a `127.0.0.1`.

## Scripts

| Comando | Descrição |
| --- | --- |
| `pnpm dev` | Arranca web + API em modo de desenvolvimento |
| `pnpm build` | Build de produção de todos os pacotes |
| `pnpm lint` | Lint de todo o monorepo |
| `pnpm typecheck` | Verificação de tipos (API + web) |
| `pnpm test` | Testes da API, web e database |
| `pnpm test:cov` | Testes da API **com cobertura** (limiares; usado no CI) |
| `pnpm smoke` | Smoke test contra a API em execução |
| `pnpm docker:up` / `docker:down` | Liga ou desliga os serviços locais |
| `pnpm db:migrate` | Cria e aplica migrações (desenvolvimento) |
| `pnpm db:deploy` | Aplica migrações (produção) |
| `pnpm db:seed` | Popula a base de dados |
| `pnpm vapid:generate` | Gera chaves VAPID para as notificações no dispositivo (imprime no terminal) |
| `pnpm plugin:sync` | Copia pacotes (pnpm) e imagens Docker para `plugin/` (precisa de internet) |
| `pnpm plugin:check` | Confirma que `plugin/` chega para instalar sem internet |
| `pnpm plugin:install-offline` | Instala o projeto e carrega as imagens a partir de `plugin/`, sem internet |

## Testes e qualidade

O pipeline de CI (`.github/workflows/ci.yml`) corre em cada *push* e *pull request* para `main`:

| Job | O que valida |
| --- | --- |
| `audit` | Análise de vulnerabilidades nas dependências (Trivy, HIGH/CRITICAL) |
| `test` | Migrações + seed, typecheck, lint, testes da API com `test:cov`, build e teste de backup/restore |
| `docker` | Build das imagens Docker da API e da web |
| `compose-smoke` | Levanta a stack completa e testa API, upload de media e site |

O ramo `main` está protegido: só aceita alterações com todos os *checks* aprovados.

## Segurança e RGPD

- Registo público **desativado**. Novas contas têm o papel `NONE` por omissão.
- **Helmet**, limites de tamanho de *body* e validação de DTOs.
- **Rate limiting** com Redis e **honeypot** no formulário de inscrições.
- **Passkeys** (WebAuthn) e troca obrigatória de password no primeiro login.
- Validação das variáveis de ambiente obrigatórias em produção (auth, SMTP, S3, notificações).
- **RGPD**: consentimento explícito, página de privacidade, e exportação e eliminação de dados pessoais a partir do backoffice.

## Deploy

A aplicação está preparada para deploy com **Docker** em [Coolify](https://coolify.io/) (ou qualquer plataforma de containers):

1. Provisionar **PostgreSQL**, **Redis** e storage **S3/R2**, sempre com credenciais fortes.
2. Deploy de `apps/api` (`apps/api/Dockerfile`, porta `3001`), **apenas na rede interna**.
3. Deploy de `apps/web` (`apps/web/Dockerfile`, porta `3000`).
4. Configurar o *reverse proxy* no mesmo domínio:
   - `/` → web
   - `/api` → api
5. Definir as variáveis de ambiente a partir de `.env.example`, com segredos reais.

Os detalhes estão em [`docker/COOLIFY.md`](docker/COOLIFY.md).

## Documentação

- [`docs/engenharia/00-indice.md`](docs/engenharia/00-indice.md): documentação de engenharia completa (índice)
- [`docs/RUNBOOK.md`](docs/RUNBOOK.md): operação, backups e resolução de problemas
- [`docker/COOLIFY.md`](docker/COOLIFY.md): guia de deploy
- [`.env.example`](.env.example): referência de todas as variáveis de ambiente

## Documentação de engenharia

Começar pelo índice: [`docs/engenharia/00-indice.md`](docs/engenharia/00-indice.md) (requisitos, casos de uso, modelo de dados, arquitetura, API, testes, segurança e operação).

| Documento | Conteúdo |
| --- | --- |
| [`docs/LEARNING.md`](docs/LEARNING.md) | Guia de aprendizagem + auto-avaliação |
| [`docs/testing.md`](docs/testing.md) | Estratégia de testes, mocks e cobertura (`test:cov`) |

## Autor

**Pedro Pinho**: [@PedroPinho17](https://github.com/PedroPinho17)

---

<sub>© Pedro Pinho. Todos os direitos reservados.</sub>
