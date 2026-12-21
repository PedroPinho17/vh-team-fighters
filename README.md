<div align="center">

<img src="apps/web/public/logo.png" alt="VH Team Fighters" width="120" />

# VH Team Fighters

[Português (PT)](./README.pt.md) | English

[![CI](https://github.com/PedroPinho17/vh-team-fighters/actions/workflows/ci.yml/badge.svg)](https://github.com/PedroPinho17/vh-team-fighters/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-TypeORM-4169E1?logo=postgresql&logoColor=white)

</div>

**Full-stack club platform for the VH Team Fighters kickboxing club: public multilingual site, association hub and admin backoffice.**

**[View demo](https://vhteam-demo-site.onrender.com/)** · free server: the first visit can take about 1 minute while it wakes up. Demo access to the backoffice available on request.

| Home | Schedule on the phone | Admin dashboard |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home-desktop.png" alt="Home page on the desktop" width="380" /> | <img src="docs/screenshots/horarios-mobile.png" alt="Class schedule on a phone" width="150" /> | <img src="docs/screenshots/admin-painel-desktop.png" alt="Admin dashboard on the desktop" width="380" /> |

- **CI with E2E tests:** every pull request runs the main flows in a real browser.
- **2FA and role-based permissions** in the backoffice.
- **Site in 4 languages** with automatic translations.
- **AI assistant** that only reads database views.

---

## Contents

- [Overview](#overview)
- [Visual previews](#visual-previews)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Testing and CI quality gates](#testing-and-ci-quality-gates)
- [Security and GDPR](#security-and-gdpr)
- [Deployment](#deployment)
- [Documentation](#documentation)
- [Licence](#licence)

## Overview

VH Team Fighters is a full-stack platform for a kickboxing club. It has three parts:

- **Public site** in four languages (`pt`, `en`, `es`, `fr`): club, fighters, coaches, schedule,
  events, news, gallery, graduations, sponsors and contacts, with an enrolment form.
- **Association hub** (`/associacao`): themed nights, menus and activities, a red announcement bar
  above the navigation when an event is within 7 days, `.ics` calendar export, WhatsApp bookings
  and a dedicated association map, separate from the gym map.
- **Admin backoffice** (`/admin`): the club manages content, members, plans and payments without
  touching code.

The project is a **monorepo** (pnpm workspaces + Turborepo). Frontend, API and data layer are
separate packages that share types.

## Visual previews

The full archive of design mockups is indexed in [`docs/mockups/README.md`](docs/mockups/README.md).

| Home | Association: where we are |
| --- | --- |
| ![Home](docs/mockups/home-01-inicio.png) | ![Association map](docs/mockups/associacao-04-onde-estamos.png) |

| Announcement bar above the navbar | Backoffice login |
| --- | --- |
| ![Announcement bar](docs/mockups/barra-anuncio-02-acima-do-menu.webp) | ![Backoffice login](docs/mockups/backoffice-login.png) |

## Features

### Public site

| Route | Description |
| --- | --- |
| `/` | Home page, editable in the backoffice, with FAQ, contacts and the gym map |
| `/historia`, `/coaches`, `/lutadores` | Club history, coaching staff and fighter profiles |
| `/modalidades`, `/horarios`, `/graduacoes` | Disciplines, weekly training schedule and graduations |
| `/eventos`, `/noticias`, `/galeria` | Events, news (by slug) and photo gallery |
| `/associacao` | Association hub: next event, «Where we are» map, past events |
| `/patrocinadores` | Sponsors |
| `/contactos` | Contacts, enrolment form, gym map and association card |
| `/privacidade` | Privacy policy (GDPR) |
| `/[slug]` | Custom pages built from blocks in the backoffice |

- Content translations for `en`, `es` and `fr` (DeepL, optional).
- Maps: Leaflet with free OpenStreetMap tiles in a dark style, loaded only after the visitor
  accepts (no third-party request before consent).
- Optional public chat assistant and push notifications (Web Push / VAPID).
- Modules (association, sponsors, enrolments, plans, payment receipts, public chat and others)
  can be switched on and off in the backoffice.

### Backoffice (`/admin`)

- Content: home page, pages, menu, people, schedule, disciplines, events, news, gallery, FAQ,
  history, sponsors, translations and email templates.
- Members and athletes, plans, charges and payments, with **non-fiscal branded PDF receipts**.
- Validation of Portuguese **NIF** and phone numbers.
- **Club Analytics** (`/admin/estatisticas`): growth and activity of the club over time.
- **Admin Assistant v2**: questions about the club's data answered by an OpenAI-compatible LLM
  (optional), with member names pseudonymised before they leave the server.
- Association settings, including **admin-only Nominatim geocoding** of the association address
  (`POST /api/admin/geocode`, rate limited, never called from public pages).
- Accounts with password and **passkeys** (WebAuthn); roles `SUPER_ADMIN`, `ADMIN`, `PRESIDENT`,
  `EDITOR` and `NONE` (no backoffice access).

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | [Next.js 15](https://nextjs.org/) (App Router), React 19, Tailwind CSS 4, lucide-react |
| Maps | [Leaflet](https://leafletjs.com/) + react-leaflet, [OpenStreetMap](https://www.openstreetmap.org/) tiles, Nominatim (admin geocoding) |
| API | [NestJS 11](https://nestjs.com/), class-validator, Helmet |
| Authentication | [Better Auth](https://www.better-auth.com/) + passkeys |
| Database | PostgreSQL + [TypeORM](https://typeorm.io/) (`pg`) |
| Queues and cache | Redis + [BullMQ](https://docs.bullmq.io/) (emails, reminders, rate limiting) |
| Media | S3-compatible storage: Garage (local) / Cloudflare R2 (production) |
| Email | Nodemailer (SMTP), with Mailpit in development |
| PDF | PDFKit (receipts) |
| Observability | Sentry (optional, enabled by DSN) |
| Infrastructure | Docker, Docker Compose, Coolify |
| CI | GitHub Actions |

## Architecture

```text
                    ┌────────────────────────────┐
  Browser  ───────► │  Reverse proxy (domain)    │
                    └─────────────┬──────────────┘
                     /            │           /api
                     ▼            │            ▼
            ┌──────────────┐      │    ┌──────────────┐
            │  apps/web    │──────┘──► │  apps/api    │  (internal network)
            │  Next.js     │  proxy    │  NestJS      │
            │  :3000       │  /api     │  :3001       │
            └──────────────┘           └──────┬───────┘
                                              │
                    ┌─────────────────┬───────┴────────┬──────────────┐
                    ▼                 ▼                ▼              ▼
               PostgreSQL           Redis           S3 / R2         SMTP
               (TypeORM)          (BullMQ)          (media)        (emails)
```

- The browser always talks to **one domain**. Next.js forwards `/api` to the NestJS API, which
  keeps session cookies same-site.
- The API is **never exposed directly** to the internet.

## Repository layout

```text
vh-team-fighters/
├── apps/
│   ├── web/              # Next.js: public site + backoffice
│   ├── api/              # NestJS: REST API, auth, queues, media, PDF
│   └── e2e/              # Playwright: browser tests and README screenshots
├── packages/
│   ├── database/         # TypeORM: entities, migrations and seed
│   └── shared/           # Shared types and utilities
├── docker/               # Entrypoints, Garage config and Coolify notes
├── docs/
│   ├── engenharia/       # Engineering documentation (pt-PT)
│   ├── mockups/          # Archived design mockups
│   └── RUNBOOK.md        # Operations, backups and procedures
├── scripts/              # env-sync, smoke-check, vapid:generate, dev snapshots, plugin:*
├── plugin/               # Offline copy of dependencies (only its README is in git)
├── docker-compose.yml    # Local services (Postgres, Redis, Garage, Mailpit)
├── turbo.json
└── pnpm-workspace.yaml
```

## Getting started

### Prerequisites

- [Node.js 22](https://nodejs.org/)
- [pnpm 9](https://pnpm.io/) (`corepack enable`)
- [Docker](https://www.docker.com/) + Docker Compose

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/PedroPinho17/vh-team-fighters.git
cd vh-team-fighters

# 2. Install dependencies
pnpm install

# 3. Configure environment variables
cp .env.example .env
# Fill in at least: ADMIN_EMAIL, ADMIN_PASSWORD (>= 12 characters),
# BETTER_AUTH_SECRET (>= 32 characters) and ENROLLMENT_NOTIFY_TO

# 4. Start local services (Postgres, Redis, Garage S3, Mailpit)
pnpm docker:up

# 5. Prepare the database
pnpm db:migrate
pnpm db:seed

# 6. Start in development mode
pnpm dev
```

There are no default credentials in the repository: the seed creates the admin user from
`ADMIN_EMAIL` and `ADMIN_PASSWORD` in your `.env`.

To move the development database and images between machines: `pnpm dev:snapshot` /
`pnpm dev:restore` (see the [RUNBOOK](docs/RUNBOOK.md#levar-os-dados-de-dev-para-outro-pc)).

### Windows notes

- Use **`127.0.0.1`**, not `localhost`, for the Docker services (`DATABASE_URL`, `REDIS_URL`).
  On Windows `localhost` can resolve to IPv6 `::1` first, where the containers are not listening.
  `.env.example` already uses `127.0.0.1`.
- For a local production build of the web app, disable the standalone output, which needs
  symlink permissions that Windows does not grant by default:

  ```powershell
  $env:NEXT_STANDALONE="false"; pnpm --dir apps/web build
  ```

- If `pnpm dev` is running, `apps/web/.next` may be locked; build from a separate `git worktree`
  instead of stopping the dev server.

### Offline installs

With internet access, `pnpm plugin:sync` stores every package in `pnpm-lock.yaml` and the
project's Docker images in `plugin/`. Later, without network, `pnpm plugin:install-offline`
installs everything from there. See [plugin/README.md](plugin/README.md).

### Local addresses

| Service | URL |
| --- | --- |
| Site | http://localhost:3000 |
| Backoffice | http://localhost:3000/admin/login |
| API (health / ready) | http://localhost:3001/api/health · `/api/ready` |
| Mailpit (emails) | http://localhost:8025 |
| Garage S3 (API / web) | `:3900` / `:3902` |
| PostgreSQL | `127.0.0.1:5435` |
| Redis | `127.0.0.1:6382` |

Infrastructure services bind to `127.0.0.1` only.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start web + API in development mode |
| `pnpm build` | Production build of every package |
| `pnpm lint` | Lint the whole monorepo |
| `pnpm typecheck` | Type checking (API + web) |
| `pnpm test` | API, web and database tests |
| `pnpm e2e` | Browser tests with Playwright ([how to run](docs/testing.md)) |
| `pnpm screenshots` | Regenerates `docs/screenshots/` from the seed data |
| `pnpm test:cov` | API tests **with coverage thresholds** (used in CI) |
| `pnpm smoke` | Smoke test against a running API |
| `pnpm docker:up` / `docker:down` | Start or stop local services |
| `pnpm db:migrate` | Create and apply migrations (development) |
| `pnpm db:deploy` | Apply migrations (production) |
| `pnpm db:seed` | Seed the database |
| `pnpm vapid:generate` | Generate VAPID keys for push notifications (printed to the terminal) |
| `pnpm plugin:sync` / `plugin:check` / `plugin:install-offline` | Offline dependency cache |

## Testing and CI quality gates

The CI pipeline (`.github/workflows/ci.yml`) runs on every push and pull request to `main`:

| Job | What it checks |
| --- | --- |
| `audit` | Dependency vulnerability scan (Trivy, HIGH/CRITICAL) |
| `test` | Migrations + seed against PostgreSQL, typecheck, lint, API tests with coverage thresholds, web and database tests, build and backup/restore test |
| `docker` | Docker image builds for the API and the web app |
| `e2e` | Runs the main flows in a browser (site, backoffice, email, accessibility) |
| `compose-smoke` | Starts the full stack and tests the API, media upload and the site |

`main` is protected: changes are merged only when every check passes. Testing strategy and
coverage are described in [`docs/testing.md`](docs/testing.md) and
[`docs/engenharia/09-testes-e-qualidade.md`](docs/engenharia/09-testes-e-qualidade.md).

## Security and GDPR

- Public sign-up is **disabled**; new accounts get the `NONE` role.
- Helmet, body size limits, DTO validation and a permission matrix per role.
- Redis-backed **rate limiting** and a **honeypot** on the enrolment form.
- **Passkeys** (WebAuthn) and a mandatory password change on first login.
- Required environment variables are validated in production (auth, SMTP, S3, notifications).
- Maps load only after consent; geocoding runs server-side and only for admins.
- **GDPR**: explicit consent, privacy page, export and deletion of personal data from the
  backoffice, and pseudonymisation of names sent to the admin assistant.

## Deployment

The application is packaged for **Docker** on [Coolify](https://coolify.io/) (or any container
platform):

1. Provision **PostgreSQL**, **Redis** and **S3/R2** storage, always with strong credentials.
2. Deploy `apps/api` (`apps/api/Dockerfile`, port `3001`) on the **internal network only**.
3. Deploy `apps/web` (`apps/web/Dockerfile`, port `3000`).
4. Configure the reverse proxy on a single domain: `/` to web, `/api` to api.
5. Set environment variables from `.env.example`, with real secrets.

Details are in [`docker/COOLIFY.md`](docker/COOLIFY.md).

## Documentation

Engineering documentation is written in European Portuguese. Start with the index:
[`docs/engenharia/00-indice.md`](docs/engenharia/00-indice.md).

| Document | Content |
| --- | --- |
| [`docs/engenharia/`](docs/engenharia/00-indice.md) | Scope, requirements, use cases, data model, architecture and decisions, API, tests, security and operations |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md) | Operations, backups and troubleshooting |
| [`docs/mockups/README.md`](docs/mockups/README.md) | Archived design mockups by area |
| [`docs/testing.md`](docs/testing.md) | Testing strategy, mocks and coverage |
| [`docs/LEARNING.md`](docs/LEARNING.md) | Learning guide and self-assessment |
| [`docker/COOLIFY.md`](docker/COOLIFY.md) | Deployment guide |
| [`.env.example`](.env.example) | Reference for every environment variable |

## Licence

Copyright (c) 2026 Pedro Pinho. All rights reserved.

This is **proprietary software**. Copying, modification, redistribution, sublicensing or
commercial use without prior written permission from Pedro Pinho is prohibited. See
[`LICENSE`](LICENSE).

Open-source components used by the project remain under their own licences; see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

**Author:** Pedro Pinho ([@PedroPinho17](https://github.com/PedroPinho17))
