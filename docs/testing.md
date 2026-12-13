# Estratégia de testes — VH Team Fighters

Este projeto usa **Vitest** (não Jest) na API e na web. Os conceitos são os mesmos: *runners* de testes, *mocks*, e **cobertura** com limiar que faz falhar o CI se a cobertura descer.

---

## 1. Pirâmide de testes

| Tipo | O quê | Onde | BD real? |
| --- | --- | --- | --- |
| **Unitário** | Serviços e funções com repositórios / Redis / filas **mocked** | `apps/api/src/**/*.spec.ts` (maioria) | Não |
| **HTTP / integração leve** | Controllers Nest com `TestingModule` + stubs | `*.http.spec.ts`, guards | Não (serviços *stub*) |
| **Smoke / e2e de stack** | Health, inscrição, media, billing contra compose | CI `compose-smoke`, `scripts/smoke-*.sh` | Sim (Postgres/Redis/S3) |

**Regra deste trabalho de engenharia:** testes unitários de billing **não** abrem PostgreSQL — mockam `Repository`, `DataSource.transaction` e `ModulesService`.

---

## 2. O que se mocka e porquê

| Dependência | Mock? | Porquê |
| --- | --- | --- |
| TypeORM `Repository` / `createQueryBuilder` | Sim | Isola a regra de negócio; rápido e determinístico |
| `DataSource.transaction` | Sim | Testa o callback sem COMMIT real |
| `ModulesService.isEnabled` | Sim | Liga/desliga flags sem Redis/BD |
| `AuditService.record` | Sim | Verifica que a auditoria é chamada, sem I/O |
| Filas BullMQ (`Queue.add`) | Sim | Evita Redis |
| SMTP / DeepL / S3 | Sim (nos unitários) | Sem rede externa |

Helper de query builder: `apps/api/src/testing/query-builder.mock.ts` (`mockQb`).

---

## 3. Serviços com mais lógica de negócio

| Serviço | Ficheiro de teste | Notas |
| --- | --- | --- |
| `MembersService` | `members.service.spec.ts` | CRUD, conversão de inscrição, export |
| `EnrollmentsService` | `enrollments.service.spec.ts`, `enrollments.dto.spec.ts` | Criação pública (honeypot/rate limit); admin: `getById`, criar, editar contacto, eliminar (409 se já convertida), auditoria |
| `ChargesService` | `charges.service.spec.ts` | Geração idempotente, pagamentos, waive, export; cobrança avulsa (`createOneOff`: período sintético, plano do sócio, 400/404/403), edição (`update`: 409 com pagamentos/`PAID`, lock `FOR UPDATE`, período intocado) e eliminação (`remove`: conta pagamentos **antes** do delete, 409 «Dispensar», nunca depende do `CASCADE`); auditoria na transação |
| `PaymentsService` | `payments.service.spec.ts` | Listagem com filtros; anulação (`voidPayment`); edição (`updatePayment`: recálculo do estado da cobrança na mesma transação, excesso → 400, `memberId` = `Charge.memberId`, auditoria `PAYMENT_UPDATED`, recibo só após commit e tolerante a falha da fila) |
| Rotas HTTP admin de cobranças/pagamentos | `charges.http.spec.ts`, `auth/admin-routes.http.spec.ts` | `POST /charges/one-off`, `PATCH`/`DELETE /charges/:id`, `PATCH /payments/:id`: 401 sem sessão, 403 EDITOR; DTOs (`period`/`memberId` não editáveis) |
| Leitura admin por id (`GET /api/admin/<entidade>/:id`) | `events`, `posts`, `faq`, `gallery`, `modalities`, `schedule`, `plans`, `sponsors`, `associacao` (`*.service.spec.ts`, `*.controller.spec.ts`, `plans/sponsors/associacao.http.spec.ts`), `auth/admin-routes.http.spec.ts` | `getAdmin(id)` → 404 se ausente; mesmos guards/roles/flags da listagem (planos: 403 se o módulo do tipo estiver desligado; patrocinadores: EDITOR recebe vista restrita); 401 sem sessão |

**Meta pedagógica:** ≥ **70% de linhas** nestes serviços.  
**Meta de CI (global):** limiares em `apps/api/vitest.config.ts` e `apps/web/vitest.config.ts` = cobertura atual **arredondada para baixo** (anti-regressão). Se a cobertura descer, `test:cov` falha. No web há um piso global e um mais alto para `src/lib/**` (lógica pura).

---

## 4. Como correr

Na raiz do monorepo:

```bash
# Testes sem relatório de cobertura (rápido)
pnpm test

# API e web com cobertura + limiares (o que o CI usa)
pnpm test:cov
# ou só um pacote:
pnpm --filter @vh/api test:cov
pnpm --filter web test:cov

# Turborepo
pnpm exec turbo run test:cov --filter=@vh/api
```

Web e database: `pnpm --filter web test`, `pnpm --filter @vh/database test` (Vitest; a web não aplica o mesmo limiar de linhas da API).

---

## 5. Ler o relatório de cobertura

Após `pnpm --filter @vh/api test:cov`:

1. **Consola** — tabela por ficheiro (`% Stmts`, `% Branch`, `% Funcs`, `% Lines`) e *Coverage summary*.
2. **`apps/api/coverage/lcov.info`** — formato LCOV (ferramentas / IDEs).
3. **`apps/api/coverage/index.html`** — abrir no browser para ver linhas vermelhas/verdes.

### Linhas vs ramos (branches)

| Métrica | Significado |
| --- | --- |
| **Lines / Statements** | Quantas linhas/instruções foram executadas pelo teste |
| **Branches** | Quantos lados de um `if` / ternário / `&&` foram tomados |
| **Functions** | Quantas funções foram chamadas |

Podes ter **alta cobertura de linhas** e **ramos fracos** se só testares o caminho feliz. Os limiares actuais cobrem as quatro métricas.

---

## 6. CI

Em `.github/workflows/ci.yml`, o job `test` corre:

```text
pnpm --filter @vh/api test:cov
```

Se a cobertura ficar **abaixo** dos `thresholds` do `vitest.config.ts`, o Vitest termina com código ≠ 0 e o CI falha.

Smoke e2e (`compose-smoke`) continua a validar billing contra BD real — complementar, não substituto dos unitários.

---

## 7. Boas práticas ao adicionar testes

1. Preferir `new Service(deps as never)` com mocks explícitos (padrão já usado em charges/members).
2. Não importar `.env` nem credenciais.
3. Não alterar código de produção só para “facilitar” o teste; se um teste revelar um *bug*, reportar e parar.
4. Nomear casos pelo comportamento (`rejects invalid method filter`), não pelo número da linha.

**Nota (schema):** `payment.entity.ts` declara só a FK de coluna única (`chargeId`); um futuro `migration:generate` tentaria repor `Payment_chargeId_fkey` — rever qualquer migração gerada à mão.

---

## 8. Papéis (web + API)

| Área | Spec |
| --- | --- |
| Hierarquia web (`hasRoleAtLeast`, `isAdminOrAbove`, gate Segurança) | `apps/web/src/lib/roles.spec.ts` |
| Hierarquia API | `apps/api/src/auth/role-hierarchy.spec.ts` |
| `RolesGuard` unitário / HTTP | `roles.guard.spec.ts`, `roles-http.spec.ts` |
| `AdminGuard` conta inativa (`active === false` → 403 «Conta desativada.») | `apps/api/src/auth/auth.guard.spec.ts` |
| Utilizadores — serviço (auto-eliminação, último Super Admin, mudança de papel, desativar em vez de apagar, criação com `hashPassword` mockado, reset) | `apps/api/src/users/users.service.spec.ts` |
| Utilizadores — DTOs / password temporária / email SMTP | `users.dto.spec.ts`, `users.password.spec.ts`, `users.mailer.spec.ts` |
| Utilizadores — HTTP (SUPER_ADMIN 200; ADMIN/EDITOR 403; sem sessão 401) | `apps/api/src/users/users.http.spec.ts`, `admin-routes.http.spec.ts` |
| Utilizadores — UI (`canManageUsers`, opções de papel, mensagens de confirmação, nav `superAdminOnly`) | `apps/web/src/lib/admin-users.spec.ts`, `admin-nav.spec.ts` |
| Apagar nas listas admin (confirm que nomeia o item: `Apagar «nome»? Esta ação é permanente.`; rótulos de galeria/horário) — as listas de eventos, galeria e horários mostram o badge «rascunho» | `apps/web/src/lib/admin-delete.spec.ts` |
| Migração `UserActive1766100000000` | `packages/database/src/migrations/migrations.spec.ts` |

## 8b. Mapa público

| Área | Spec |
| --- | --- |
| URLs embed / morada / extração iframe | `apps/web/src/lib/maps.spec.ts` |
| Home contact (3 estados) | `apps/web/src/components/home/home-contact-section.spec.tsx` |
| `/contactos` + `PublicContactMap` | `contactos-map.spec.tsx`, `public-contact-map.spec.tsx` |
| CSP `frame-src` | `apps/web/src/lib/security-headers.spec.ts` |

## 8c. Hero image position

| Área | Spec |
| --- | --- |
| DTO (`heroImagePosition`) | `apps/api/src/home/home.dto.spec.ts` |
| `HomeService` update | `apps/api/src/home/home.service.spec.ts` |
| `HomeHero` style / fallback | `apps/web/src/components/home/home-hero.spec.tsx` |
| Admin form payload | `apps/web/src/lib/home-admin-payload.spec.ts` |
| Migração | `packages/database/src/migrations/migrations.spec.ts` (`HeroImagePosition1766000000000`) |

---

## 9. Referências

| Artefacto | Caminho |
| --- | --- |
| Config Vitest + limiares | `apps/api/vitest.config.ts` |
| Script | `apps/api/package.json` → `test` / `test:cov` |
| Turbo | `turbo.json` → tarefa `test:cov` |
| CI | `.github/workflows/ci.yml` |
| Requisitos / fluxos testados | [`requirements.md`](./requirements.md), [`activity-diagrams.md`](./activity-diagrams.md) |
