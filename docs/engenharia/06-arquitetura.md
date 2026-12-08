# Arquitetura

## 1. Contexto (C4 L1)

```mermaid
flowchart LR
  Visitante[Visitante / browser]
  Staff[Equipa backoffice]
  SMTP[SMTP / Mailpit]
  DeepL[DeepL API]
  LLM[LLM opcional]
  S3[S3 / R2 / Garage]
  Sistema[VH Team Fighters]

  Visitante --> Sistema
  Staff --> Sistema
  Sistema --> SMTP
  Sistema --> DeepL
  Sistema --> LLM
  Sistema --> S3
```

O sistema expõe um único domínio HTTP: o Next.js faz *proxy* de `/api` para o NestJS (cookies same-site). Em produção a API não é pública — ver [`GO_LIVE.md`](../GO_LIVE.md).

## 2. Contentores (C4 L2)

```mermaid
flowchart TB
  subgraph Browser
    UI[Next.js apps/web :3000]
  end
  subgraph Backend
    API[NestJS apps/api :3001]
  end
  subgraph Data
    PG[(PostgreSQL)]
    Redis[(Redis)]
    Obj[S3-compatível]
  end
  UI -->|proxy /api| API
  API --> PG
  API --> Redis
  API --> Obj
  UI -->|URLs públicas media| Obj
```

| Contentor | Responsabilidade |
| --- | --- |
| `apps/web` | Site + `/admin`; RSC/App Router; revalidação por *tags* |
| `apps/api` | REST, Better Auth, BullMQ workers, rate limits |
| `packages/database` | Entities, migrações, seed |
| `packages/shared` | Tipos partilhados (pricing, locales, campos traduzíveis) |
| PostgreSQL | Fonte de verdade |
| Redis | Cache de payloads, filas BullMQ, throttles |
| S3 | Objetos media |

## 3. Layout do monorepo

```text
apps/web          Next.js 15 + React 19 + Tailwind 4
apps/api          NestJS 11 + TypeORM + Better Auth + BullMQ
packages/database TypeORM entities + migrations
packages/shared   enums/helpers partilhados
docker/           Garage, Coolify notes
docs/             RUNBOOK, GO_LIVE, engenharia/
```

pnpm workspaces + Turborepo (`turbo.json`) orquestram build/`dependsOn`.

## 4. Fluxo de pedido típico

1. Browser → Next (`:3000`) página pública.
2. Server Component faz *fetch* a `INTERNAL_API_URL` / proxy `/api/public/...`.
3. Nest aplica `PublicLocaleInterceptor` (`?lang=`), lê Redis ou Postgres, resolve traduções.
4. Resposta JSON; Next pode cachear com *tags* ([`cache-tags.ts`](../../apps/web/src/lib/cache-tags.ts)).
5. Gravação admin → API → Postgres → invalida Redis → (se `/api/admin/translations`, devolve `tags`) → página admin `useAdminSave` chama `revalidateSite` → `revalidateTag`.

## 5. Autenticação e RBAC

- Better Auth montado em `/api/auth/*` ([`main.ts`](../../apps/api/src/main.ts), [`auth.ts`](../../apps/api/src/auth/auth.ts)).
- `disableSignUp: true`; roles em coluna `user.role`.
- **AuthGuard** — sessão válida.
- **AdminGuard** — papel backoffice + `active` + não `mustChangePassword`.
- **RolesGuard** + `@Roles` — SUPER_ADMIN faz bypass.
- **ModuleFlagGuard** — feature flags.

## 6. Caching

| Camada | Exemplos |
| --- | --- |
| Redis API | `public:home`, `public:site-content`, `public:nav`, `public:modules`, … ([`cache-keys.ts`](../../apps/api/src/common/cache-keys.ts)) |
| Next tags | tags por domínio de conteúdo; **independentes de locale** |
| TranslationCache | dedupe DeepL por hash |

## 7. Jobs BullMQ

| Fila | Agendamento | Função |
| --- | --- | --- |
| `billing-monthly` | Cron 06:00 Lisbon | ensure mensalidades |
| `enrollment-email` | sob pedido | notificar equipa |
| `email-reminders` | sob pagamento / run manual | recibos e lembretes |
| `content-translation-refresh` | debounce 5s após CMS | refrescar DeepL |

Idempotência da faturação: inserts `orIgnore` / conflito na UK (`memberId`,`kind`,`period`).

## 8. i18n e ContentTranslation

Precedência: manual → DeepL fresco (`sourceHash`) → live DeepL (orçamento 2500 ms) → PT. Campos `NEVER_TRANSLATE` em [`translate.service.ts`](../../apps/api/src/translate/translate.service.ts).

## 9. Media

`POST /api/admin/media/presign` → cliente PUT direto ao bucket. URLs públicas via `S3_PUBLIC_URL` / `NEXT_PUBLIC_S3_*`.

## 10. Module flags

Chaves em `MODULE_FLAG_KEYS` ([`enums.ts`](../../packages/database/src/enums.ts)): payments, membership, plans, email_reminders, public_chat, admin_assistant, enrollments, events, news, gallery, faq, association, sponsors, history.

## 11. Erros e logging

- Validação class-validator → 400.
- Guards → 401/403/404 conforme contexto.
- Sentry opcional (`SENTRY_DSN`).
- Falhas de email refletidas em `EnrollmentStatus.FAILED` / `ReminderSendStatus.FAILED`.
