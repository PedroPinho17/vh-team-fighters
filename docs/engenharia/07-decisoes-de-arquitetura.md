# Decisões de arquitetura (ADR)

Datas aproximadas a partir de `git log` e migrações. Formato: contexto, decisão, alternativas, consequências.

## ADR-01 — Monorepo pnpm + Turborepo

| | |
| --- | --- |
| **Data** | Fundação do repositório (estrutura atual no README) |
| **Contexto** | Web, API e esquema partilham tipos (roles, pricing, locales). |
| **Decisão** | Workspaces pnpm + Turborepo; pacotes `@vh/database` e `@vh/shared`. |
| **Alternativas** | Repositórios separados; Nx. |
| **Consequências** | Um `pnpm install`/`test`; builds ordenados; CI único. |

## ADR-02 — NestJS + TypeORM (em vez de Prisma)

| | |
| --- | --- |
| **Data** | Migração documentada no RUNBOOK; esquema TypeORM desde `1764750000000-InitialSchema` |
| **Contexto** | Persistência relacional com migrações SQL explícitas e Better Auth em `pg.Pool`. |
| **Decisão** | NestJS 11 + TypeORM + PostgreSQL. |
| **Alternativas** | Prisma; Adonis; API Next Route Handlers. |
| **Consequências** | Controlo fino de SQL (`orIgnore`, locks); mais código de entidades. |

## ADR-03 — Better Auth

| | |
| --- | --- |
| **Data** | Esquema auth na InitialSchema; evolução passkeys/perfil 2026-12 |
| **Contexto** | Sessões cookie, password, WebAuthn, sem registo público. |
| **Decisão** | Better Auth em `/api/auth/*`, `disableSignUp: true`. |
| **Alternativas** | Auth.js; Keycloak; auth caseiro. |
| **Consequências** | Menos código de sessão; integração Nest via *handlers*; rate limits próprios. |

## ADR-04 — Postgres como única fonte de verdade

| | |
| --- | --- |
| **Data** | Contínua |
| **Contexto** | CMS, billing e auth no mesmo clube. |
| **Decisão** | Um PostgreSQL; Redis só cache/filas/throttle. |
| **Alternativas** | CMS *headless* externo; billing SaaS. |
| **Consequências** | Backup único crítico; transacções cross-domínio. |

## ADR-05 — Redis + BullMQ

| | |
| --- | --- |
| **Data** | Filas de email/inscrição desde início operacional; billing cron em **2026-12-06** (`5972128`) |
| **Contexto** | Emails e jobs não podem bloquear o request HTTP. |
| **Decisão** | Redis + BullMQ para enrollment, reminders, translation refresh, billing-monthly. |
| **Alternativas** | Cron SO; SQS; só *request*-driven. |
| **Consequências** | Dependência Redis no ready/health; workers no mesmo processo API. |

## ADR-06 — DeepL com *overrides* manuais

| | |
| --- | --- |
| **Data** | ContentTranslations **2026-12** (`176560…`); i18n público em commits `df26142` / PR #13 |
| **Contexto** | Site em pt/en/es/fr sem tradutores *full-time*. |
| **Decisão** | PT fonte; DeepL + `ContentTranslation` manual; cache por hash. |
| **Alternativas** | Só manual; só i18n estático. |
| **Consequências** | Custo API DeepL; timeout 2,5 s no caminho público; campos NEVER_TRANSLATE. |

## ADR-07 — Cache por *tags* Next.js

| | |
| --- | --- |
| **Data** | **2026-12-04** `25875fe` Secure site revalidation… |
| **Contexto** | Publicar alterações admin de imediato em 4 línguas. |
| **Decisão** | Tags de cache agnósticas de locale; só mutações de `content-translations` devolvem `tags`; a página admin chama `revalidateSite` após gravar. |
| **Alternativas** | ISR por path; Redis só na API. |
| **Consequências** | Uma invalidação cobre pt/en/es/fr; outros CMS invalidam só Redis até haver gravação de traduções. |

## ADR-08 — Billing «smart» sem botão obrigatório «gerar mensalidades»

| | |
| --- | --- |
| **Data** | **2026-12-06** `5972128` + migração `1766400000000-SmartBilling` |
| **Contexto** | Mensalidades a partir de modalidades/grupos de preço; evitar esquecer geração. |
| **Decisão** | Job diário 06:00 Lisbon + *ensure* em eventos (criar/reativar); endpoints manuais mantêm-se. |
| **Alternativas** | Só botão admin; só cron. |
| **Consequências** | Idempotência crítica; documentação legada que falava em cron «por fazer» ficou obsoleta — este ADR é a referência. |

## ADR-09 — Dinheiro em cêntimos

| | |
| --- | --- |
| **Data** | Desde MembersPaymentsCharges |
| **Contexto** | Evitar floats em EUR. |
| **Decisão** | Todos os montantes `*Cents` inteiros. |
| **Alternativas** | `numeric(12,2)`; Decimal.js só na UI. |
| **Consequências** | UI converte com `EuroInput`; CSV formata euros. |

## ADR-10 — Datas de negócio em Europe/Lisbon

| | |
| --- | --- |
| **Data** | billing.utils + smart billing 2026-12 |
| **Contexto** | Servidor pode estar em UTC; vencimentos são do clube em Portugal. |
| **Decisão** | `lisbonDate()`, cron `tz: Europe/Lisbon`, períodos `YYYY-MM` Lisboa. |
| **Alternativas** | UTC puro; timezone por utilizador. |
| **Consequências** | Testes devem fixar fuso; *edge* à meia-noite. |

## ADR-11 — heroImageMode BACKGROUND / FEATURE

| | |
| --- | --- |
| **Data** | **2026-12-07** `aa79c07` / migração `1766500000000-HeroImageMode` |
| **Contexto** | Hero full-bleed vs imagem objeto ao lado do texto. |
| **Decisão** | Enum `HeroImageMode` em SiteHome; UI admin em pt simples. |
| **Alternativas** | Dois campos booleanos; só CSS. |
| **Consequências** | Layouts distintos na web; campo nunca traduzido. |

## ADR-12 — Coolify num único VPS (OVH)

| | |
| --- | --- |
| **Data** | Documentado em [`docker/COOLIFY.md`](../../docker/COOLIFY.md), [`GO_LIVE.md`](../GO_LIVE.md) |
| **Contexto** | Custo baixo; clube pequeno. |
| **Decisão** | Compose/Coolify: web+api+postgres+redis+proxy Traefik no mesmo VPS; S3/R2 externo ou Garage. |
| **Alternativas** | Kubernetes; PaaS multi-serviço. |
| **Consequências** | SPOF do VPS; backups e `x-forwarded-for` do proxy são críticos. |
