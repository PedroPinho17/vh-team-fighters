# Testes e qualidade

## 1. Estratégia

| Camada | O quê | Onde |
| --- | --- | --- |
| Unitário | Serviços, utils, guards, pricing | `*.service.spec.ts`, `billing.utils` (API e shared sem pacote de specs dedicado) |
| HTTP / integração leve | Controllers com Nest testing | `*.http.spec.ts`, `*.integration.spec.ts` |
| Postgres | Concorrência faturação, migrações smart | `*.pg.spec.ts` |
| Web | Lib admin, componentes, jargon guard | `apps/web/**/*.spec.ts(x)` |
| Database package | Migrações SQL gravadas + guarda de documentação | `packages/database/src/**/*.spec.ts` |
| Smoke | Compose CI: health, auth, enrollments, media, faturação | `.github/workflows/ci.yml` job `compose-smoke` |

Pirâmide e práticas: também [`../testing.md`](../testing.md).

## 2. Como correr

```bash
pnpm test          # api + web + database
pnpm test:cov      # api com cobertura (pisos); web+database sem piso
pnpm lint
pnpm typecheck
pnpm audit --prod --audit-level moderate   # o mesmo que a CI mostra (sem bloquear)
# Windows local build web:
# $env:NEXT_STANDALONE="false"; pnpm build
```

Por pacote: `pnpm --filter @vh/api test:cov`, `pnpm --filter web test`, `pnpm --filter @vh/database test`.

## 3. Contagens e cobertura

Contagens aproximadas no repositório (ficheiros `*.spec.ts` / `*.spec.tsx`):

| Pacote | Specs | Piso de cobertura |
| --- | --- | --- |
| `@vh/api` | ~115 | lines **91%**, statements **89%**, functions **89%**, branches **75%** ([`vitest.config.ts`](../../apps/api/vitest.config.ts)) |
| `web` | ~63 | sem thresholds |
| `@vh/database` | 3+ (`migrations`, `engenharia-doc-sync` + helpers) | sem thresholds |

Não baixar os pisos da API sem decisão explícita.

## 4. CI (`.github/workflows/ci.yml`)

| Job | Função |
| --- | --- |
| `audit` | Trivy HIGH/CRITICAL em lockfile (bloqueia); `pnpm audit --prod --audit-level moderate` (só mostra, `continue-on-error`) |
| `test` | migrate, seed, typecheck, lint, `api test:cov`, `web test`, **`pnpm --filter @vh/database test`**, build, backup/restore PG |
| `docker` | Build imagens API e web |
| `compose-smoke` | Stack completa + smokes |

## 5. Quality gates locais

Os mesmos que o utilizador corre antes de *ship*: lint, typecheck, test, test:cov, audit high, `NEXT_STANDALONE=false pnpm build`.

## 6. UX checklist e jargon guard

- [`../ux-checklist.md`](../ux-checklist.md) — formulários, palavra-passe, estados OK/Parcial.
- [`admin-plain-pt.spec.ts`](../../apps/web/src/lib/admin-plain-pt.spec.ts) — falha se copy admin reintroduzir jargão EN/BR ou termos proibidos.

## 7. Guarda de documentação do modelo

`packages/database/src/engenharia-doc-sync.spec.ts` (helpers em `engenharia-doc-sync.ts`):

- cada classe em `entities` tem cabeçalho `###` em [`05-modelo-de-dados.md`](05-modelo-de-dados.md) §5 (`catalogHeadings`, correspondência de palavra inteira);
- cada ficheiro de migração é mencionado no histórico §9 (`mentionsWord`);
- cada ligação relativa em `docs/engenharia/*.md` e `docs/*.md` resolve para um ficheiro existente (`extractRelativeLinks`, mínimo 30 ligações).

Evita *drift* silencioso entre código e documentação de engenharia.