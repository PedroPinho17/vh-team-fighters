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
pnpm test:cov      # api e web com cobertura (pisos); database sem piso
pnpm lint
pnpm typecheck
pnpm audit --prod --audit-level moderate   # o mesmo que a CI mostra (sem bloquear)
# Windows local build web:
# $env:NEXT_STANDALONE="false"; pnpm build
```

Por pacote: `pnpm --filter @vh/api test:cov`, `pnpm --filter web test:cov`, `pnpm --filter @vh/database test`.

## 3. Contagens e cobertura

Contagens aproximadas no repositório (ficheiros `*.spec.ts` / `*.spec.tsx`):

| Pacote | Specs | Piso de cobertura |
| --- | --- | --- |
| `@vh/api` | ~115 | lines **91%**, statements **89%**, functions **89%**, branches **75%** ([`vitest.config.ts`](../../apps/api/vitest.config.ts)) |
| `web` | ~210 | global: lines **54%**, statements **53%**, functions **48%**, branches **50%**; `src/lib/**`: lines **88%**, statements **87%**, functions **90%**, branches **82%**; `src/hooks/**`: lines **82%**, statements **82%**, functions **81%**, branches **77%**; `src/app/admin/**`: lines **29%**, statements **29%**, functions **26%**, branches **26%** ([`vitest.config.ts`](../../apps/web/vitest.config.ts)) |
| `@vh/database` | 3+ (`migrations`, `engenharia-doc-sync` + helpers) | sem thresholds |

Não baixar os pisos da API nem do web sem decisão explícita; subir os do web quando a cobertura crescer. O piso global do web é mais baixo porque conta as páginas: as do admin (cerca de 30 %) têm testes de página para os formulários principais (Utilizadores, Planos, Pedidos de inscrição, Páginas, Página inicial, Menu, Definições de pagamentos, Assistente e outros), com a API simulada; as restantes são testadas sobretudo pela lógica em `src/lib` e `src/hooks`.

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

## 7. Avaliação dos assistentes

[`apps/api/eval/`](../../apps/api/eval/README.md) tem um conjunto fixo de perguntas para o Assistente do backoffice e para o chat público: dados, segurança, fora do âmbito e outras línguas. As respostas são comparadas com consultas SQL de referência corridas na mesma base de dados. Corre-se à mão, porque chama o modelo: `pnpm --filter @vh/api eval:assistant`. Na CI, `assistant-eval.spec.ts` só confirma que o conjunto é válido e que cada consulta de referência passa no validador de SQL do assistente.

## 8. Guarda de documentação do modelo

`packages/database/src/engenharia-doc-sync.spec.ts` (helpers em `engenharia-doc-sync.ts`):

- cada classe em `entities` tem cabeçalho `###` em [`05-modelo-de-dados.md`](05-modelo-de-dados.md) §5 (`catalogHeadings`, correspondência de palavra inteira);
- cada ficheiro de migração é mencionado no histórico §9 (`mentionsWord`);
- cada ligação relativa em `docs/engenharia/*.md` e `docs/*.md` resolve para um ficheiro existente (`extractRelativeLinks`, mínimo 30 ligações).

Evita *drift* silencioso entre código e documentação de engenharia.