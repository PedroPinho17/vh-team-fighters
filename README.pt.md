<div align="center">

<img src="apps/web/public/logo.png" alt="VH Team Fighters" width="120" />

# VH Team Fighters

Português (PT) | [English](./README.md)

[![CI](https://github.com/PedroPinho17/vh-team-fighters/actions/workflows/ci.yml/badge.svg)](https://github.com/PedroPinho17/vh-team-fighters/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-TypeORM-4169E1?logo=postgresql&logoColor=white)

</div>

**Plataforma completa para o clube de kickboxing VH Team Fighters: site público multilingue, espaço da associação e backoffice de administração.**

**[Ver demo](https://vhteam-demo-site.onrender.com/)** · servidor grátis: a primeira visita pode demorar cerca de 1 minuto, enquanto acorda. Acesso de demonstração disponível a pedido.

| Página inicial | Horários no telemóvel | Painel de administração |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home-desktop.png" alt="Página inicial em desktop" width="380" /> | <img src="docs/screenshots/horarios-mobile.png" alt="Horários no telemóvel" width="150" /> | <img src="docs/screenshots/admin-painel-desktop.png" alt="Painel de administração em desktop" width="380" /> |

- **CI com testes E2E:** cada pull request testa os fluxos principais num browser real.
- **2FA e permissões por cargo** no backoffice.
- **Site em 4 línguas** com traduções automáticas.
- **Assistente com IA** que só lê views da base de dados.

---

## Índice

- [Visão geral](#visão-geral)
- [Pré-visualizações](#pré-visualizações)
- [Funcionalidades](#funcionalidades)
- [Stack tecnológica](#stack-tecnológica)
- [Arquitetura](#arquitetura)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Começar](#começar)
- [Scripts](#scripts)
- [Testes e verificações de CI](#testes-e-verificações-de-ci)
- [Segurança e RGPD](#segurança-e-rgpd)
- [Deploy](#deploy)
- [Documentação](#documentação)
- [Licença](#licença)

## Visão geral

O VH Team Fighters é uma plataforma web completa para um clube de kickboxing, com três partes:

- **Site público** em quatro idiomas (`pt`, `en`, `es`, `fr`): clube, lutadores, coaches,
  horários, eventos, notícias, galeria, graduações, patrocinadores e contactos, com formulário de
  inscrição.
- **Espaço da associação** (`/associacao`): noites temáticas, ementas e atividades, uma barra
  vermelha de anúncio acima do menu quando há um evento nos próximos 7 dias, exportação para
  calendário (`.ics`), reservas por WhatsApp e um mapa próprio da associação, separado do mapa do
  ginásio.
- **Backoffice de administração** (`/admin`): a equipa gere conteúdos, sócios, planos e pagamentos
  sem tocar em código.

O projeto está organizado como **monorepo** (pnpm workspaces + Turborepo). Frontend, API e camada
de dados são pacotes separados que partilham tipos.

## Pré-visualizações

O arquivo completo das maquetas está indexado em [`docs/mockups/README.md`](docs/mockups/README.md).

| Página inicial | Associação: onde estamos |
| --- | --- |
| ![Página inicial](docs/mockups/home-01-inicio.png) | ![Mapa da associação](docs/mockups/associacao-04-onde-estamos.png) |

| Barra de anúncio acima do menu | Login do backoffice |
| --- | --- |
| ![Barra de anúncio](docs/mockups/barra-anuncio-02-acima-do-menu.webp) | ![Login do backoffice](docs/mockups/backoffice-login.png) |

## Funcionalidades

### Site público

| Rota | Descrição |
| --- | --- |
| `/` | Página inicial editável no backoffice, com perguntas frequentes, contactos e mapa do ginásio |
| `/historia`, `/coaches`, `/lutadores` | História do clube, equipa técnica e perfis dos lutadores |
| `/modalidades`, `/horarios`, `/graduacoes` | Modalidades, horário semanal de treinos e graduações |
| `/eventos`, `/noticias`, `/galeria` | Eventos, notícias (por *slug*) e galeria de fotografias |
| `/associacao` | Espaço da associação: próximo evento, mapa «Onde estamos» e eventos anteriores |
| `/patrocinadores` | Patrocinadores |
| `/contactos` | Contactos, formulário de inscrição, mapa do ginásio e cartão da associação |
| `/privacidade` | Política de privacidade (RGPD) |
| `/[slug]` | Páginas personalizadas montadas por blocos no backoffice |

- Tradução de conteúdos para `en`, `es` e `fr` (DeepL, opcional).
- Mapas: Leaflet com mosaicos gratuitos do OpenStreetMap em estilo escuro, carregados só depois
  de o visitante aceitar (nenhum pedido a terceiros antes do consentimento).
- Assistente de conversa público e notificações no dispositivo (Web Push / VAPID), ambos
  opcionais.
- Os módulos (associação, patrocinadores, inscrições, planos, comprovativos de pagamento, conversa
  pública, entre outros) ligam-se e desligam-se no backoffice.

### Backoffice (`/admin`)

- Conteúdos: página inicial, páginas, menu, pessoas, horários, modalidades, eventos, notícias,
  galeria, perguntas frequentes, história, patrocinadores, traduções e modelos de email.
- Sócios e atletas, planos, cobranças e pagamentos, com **comprovativos em PDF não fiscais** com a
  identidade do clube.
- Validação de **NIF** português e de números de telefone.
- **Estatísticas do clube** (`/admin/estatisticas`): crescimento e atividade do clube ao longo do
  tempo.
- **Assistente de administração v2**: perguntas sobre os dados do clube respondidas por um LLM
  compatível com a API da OpenAI (opcional), com os nomes dos sócios pseudonimizados antes de
  saírem do servidor.
- Definições da associação, incluindo **geocodificação da morada pelo Nominatim, só para
  administração** (`POST /api/admin/geocode`, com limite de pedidos e nunca chamada a partir de
  páginas públicas).
- Contas com password e **passkeys** (WebAuthn); funções `SUPER_ADMIN`, `ADMIN`, `PRESIDENT`,
  `EDITOR` e `NONE` (sem acesso ao backoffice).

## Stack tecnológica

| Camada | Tecnologia |
| --- | --- |
| Frontend | [Next.js 15](https://nextjs.org/) (App Router), React 19, Tailwind CSS 4, lucide-react |
| Mapas | [Leaflet](https://leafletjs.com/) + react-leaflet, mosaicos do [OpenStreetMap](https://www.openstreetmap.org/), Nominatim (geocodificação no backoffice) |
| API | [NestJS 11](https://nestjs.com/), class-validator, Helmet |
| Autenticação | [Better Auth](https://www.better-auth.com/) + passkeys |
| Base de dados | PostgreSQL + [TypeORM](https://typeorm.io/) (`pg`) |
| Filas e cache | Redis + [BullMQ](https://docs.bullmq.io/) (emails, lembretes, limite de pedidos) |
| Media | Armazenamento compatível com S3: Garage (local) / Cloudflare R2 (produção) |
| Email | Nodemailer (SMTP), com Mailpit em desenvolvimento |
| PDF | PDFKit (comprovativos) |
| Observabilidade | Sentry (opcional, ativado por DSN) |
| Infraestrutura | Docker, Docker Compose, Coolify |
| CI | GitHub Actions |

## Arquitetura

```text
                    ┌────────────────────────────┐
  Browser  ───────► │  Reverse proxy (domínio)   │
                    └─────────────┬──────────────┘
                     /            │           /api
                     ▼            │            ▼
            ┌──────────────┐      │    ┌──────────────┐
            │  apps/web    │──────┘──► │  apps/api    │  (rede interna)
            │  Next.js     │  proxy    │  NestJS      │
            │  :3000       │  /api     │  :3001       │
            └──────────────┘           └──────┬───────┘
                                              │
                    ┌─────────────────┬───────┴────────┬──────────────┐
                    ▼                 ▼                ▼              ▼
               PostgreSQL           Redis           S3 / R2         SMTP
               (TypeORM)          (BullMQ)          (media)        (emails)
```

- O browser comunica sempre com **um único domínio**. O Next.js encaminha `/api` para a API
  NestJS, o que mantém os cookies de sessão *same-site*.
- A API **nunca fica exposta diretamente** à Internet.

## Estrutura do repositório

```text
vh-team-fighters/
├── apps/
│   ├── web/              # Next.js: site público + backoffice
│   ├── api/              # NestJS: API REST, autenticação, filas, media, PDF
│   └── e2e/              # Playwright: testes no browser e capturas do README
├── packages/
│   ├── database/         # TypeORM: entidades, migrações e seed
│   └── shared/           # Tipos e utilitários partilhados
├── docker/               # Entrypoints, configuração do Garage e notas do Coolify
├── docs/
│   ├── engenharia/       # Documentação de engenharia
│   ├── mockups/          # Arquivo das maquetas
│   └── RUNBOOK.md        # Operação, cópias de segurança e procedimentos
├── scripts/              # env-sync, smoke-check, vapid:generate, cópias de dev, plugin:*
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

# 3. Configurar as variáveis de ambiente
cp .env.example .env
# Preencher pelo menos: ADMIN_EMAIL, ADMIN_PASSWORD (>= 12 caracteres),
# BETTER_AUTH_SECRET (>= 32 caracteres) e ENROLLMENT_NOTIFY_TO

# 4. Levantar os serviços locais (Postgres, Redis, Garage S3, Mailpit)
pnpm docker:up

# 5. Preparar a base de dados
pnpm db:migrate
pnpm db:seed

# 6. Arrancar em modo de desenvolvimento
pnpm dev
```

Não existem credenciais por omissão no repositório: o seed cria o utilizador de administração com
os valores de `ADMIN_EMAIL` e `ADMIN_PASSWORD` definidos no `.env`.

Para levar a base de dados e as imagens de desenvolvimento para outro computador:
`pnpm dev:snapshot` / `pnpm dev:restore` (ver o
[RUNBOOK](docs/RUNBOOK.md#levar-os-dados-de-dev-para-outro-pc)).

### Notas para Windows

- Usar **`127.0.0.1`**, e não `localhost`, para os serviços Docker (`DATABASE_URL`, `REDIS_URL`).
  No Windows, `localhost` pode resolver primeiro para o IPv6 `::1`, onde os contentores não estão
  à escuta. O `.env.example` já usa `127.0.0.1`.
- Para um build de produção local da aplicação web, desligar o modo *standalone*, que precisa de
  permissões para criar symlinks que o Windows não dá por omissão:

  ```powershell
  $env:NEXT_STANDALONE="false"; pnpm --dir apps/web build
  ```

- Com o `pnpm dev` a correr, a pasta `apps/web/.next` pode ficar bloqueada; nesse caso, fazer o
  build num `git worktree` separado em vez de parar o servidor de desenvolvimento.

### Instalação sem Internet

Com Internet, `pnpm plugin:sync` guarda em `plugin/` todos os pacotes do `pnpm-lock.yaml` e as
imagens Docker do projeto. Mais tarde, sem rede, `pnpm plugin:install-offline` instala tudo a
partir daí. Ver [plugin/README.md](plugin/README.md).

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
| `pnpm dev` | Arranca a web e a API em modo de desenvolvimento |
| `pnpm build` | Build de produção de todos os pacotes |
| `pnpm lint` | Lint de todo o monorepo |
| `pnpm typecheck` | Verificação de tipos (API + web) |
| `pnpm test` | Testes da API, da web e da base de dados |
| `pnpm e2e` | Testes no browser com Playwright ([como correr](docs/testing.md)) |
| `pnpm screenshots` | Volta a gerar `docs/screenshots/` com os dados do seed |
| `pnpm test:cov` | Testes da API **com limiares de cobertura** (usado no CI) |
| `pnpm smoke` | Smoke test contra a API em execução |
| `pnpm docker:up` / `docker:down` | Liga ou desliga os serviços locais |
| `pnpm db:migrate` | Cria e aplica migrações (desenvolvimento) |
| `pnpm db:deploy` | Aplica migrações (produção) |
| `pnpm db:seed` | Popula a base de dados |
| `pnpm vapid:generate` | Gera chaves VAPID para as notificações no dispositivo (imprime no terminal) |
| `pnpm plugin:sync` / `plugin:check` / `plugin:install-offline` | Cache offline das dependências |

## Testes e verificações de CI

O pipeline de CI (`.github/workflows/ci.yml`) corre em cada *push* e *pull request* para `main`:

| Job | O que valida |
| --- | --- |
| `audit` | Análise de vulnerabilidades nas dependências (Trivy, HIGH/CRITICAL) |
| `test` | Migrações + seed em PostgreSQL, typecheck, lint, testes da API com limiares de cobertura, testes da web e da base de dados, build e teste de cópia de segurança e reposição |
| `docker` | Build das imagens Docker da API e da web |
| `e2e` | Corre os fluxos principais num browser (site, backoffice, email, acessibilidade) |
| `compose-smoke` | Levanta a stack completa e testa a API, o envio de media e o site |

O ramo `main` está protegido: só aceita alterações com todos os *checks* aprovados. A estratégia
de testes e a cobertura estão descritas em [`docs/testing.md`](docs/testing.md) e em
[`docs/engenharia/09-testes-e-qualidade.md`](docs/engenharia/09-testes-e-qualidade.md).

## Segurança e RGPD

- Registo público **desativado**; as novas contas ficam com a função `NONE`.
- Helmet, limites de tamanho de *body*, validação de DTOs e matriz de permissões por função.
- **Limite de pedidos** com Redis e **honeypot** no formulário de inscrições.
- **Passkeys** (WebAuthn) e troca obrigatória de password no primeiro login.
- Validação das variáveis de ambiente obrigatórias em produção (autenticação, SMTP, S3,
  notificações).
- Os mapas só carregam depois do consentimento; a geocodificação corre no servidor e só para
  administração.
- **RGPD**: consentimento explícito, página de privacidade, exportação e eliminação de dados
  pessoais a partir do backoffice e pseudonimização dos nomes enviados ao assistente de
  administração.

## Deploy

A aplicação está preparada para deploy com **Docker** em [Coolify](https://coolify.io/) (ou em
qualquer plataforma de contentores):

1. Provisionar **PostgreSQL**, **Redis** e armazenamento **S3/R2**, sempre com credenciais fortes.
2. Fazer deploy de `apps/api` (`apps/api/Dockerfile`, porta `3001`), **só na rede interna**.
3. Fazer deploy de `apps/web` (`apps/web/Dockerfile`, porta `3000`).
4. Configurar o *reverse proxy* num único domínio: `/` para a web e `/api` para a API.
5. Definir as variáveis de ambiente a partir do `.env.example`, com segredos reais.

Os detalhes estão em [`docker/COOLIFY.md`](docker/COOLIFY.md).

## Documentação

Começar pelo índice da documentação de engenharia:
[`docs/engenharia/00-indice.md`](docs/engenharia/00-indice.md).

| Documento | Conteúdo |
| --- | --- |
| [`docs/engenharia/`](docs/engenharia/00-indice.md) | Âmbito, requisitos, casos de uso, modelo de dados, arquitetura e decisões, API, testes, segurança e operação |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md) | Operação, cópias de segurança e resolução de problemas |
| [`docs/mockups/README.md`](docs/mockups/README.md) | Arquivo das maquetas por área |
| [`docs/testing.md`](docs/testing.md) | Estratégia de testes, mocks e cobertura |
| [`docs/LEARNING.md`](docs/LEARNING.md) | Guia de aprendizagem e autoavaliação |
| [`docker/COOLIFY.md`](docker/COOLIFY.md) | Guia de deploy |
| [`.env.example`](.env.example) | Referência de todas as variáveis de ambiente |

## Licença

Copyright (c) 2026 Pedro Pinho. Todos os direitos reservados.

Este é **software proprietário**. É proibido copiar, modificar, redistribuir, sublicenciar ou usar
comercialmente sem autorização prévia, por escrito, de Pedro Pinho. Ver [`LICENSE`](LICENSE).

Os componentes de código aberto usados pelo projeto mantêm as suas próprias licenças; ver
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

**Autor:** Pedro Pinho ([@PedroPinho17](https://github.com/PedroPinho17))
