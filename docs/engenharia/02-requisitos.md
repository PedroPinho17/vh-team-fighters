# Requisitos

Documento derivado do código atual. Prioridade **MoSCoW**; estado **Implementado** / **Parcial** / **Por fazer** segundo evidência no repositório.

## 1. Requisitos funcionais

### 1.1 Site público

| ID | Requisito | MoSCoW | Estado | Evidência |
| --- | --- | --- | --- | --- |
| RF-01 | Homepage com secções configuráveis e `heroImageMode` (BACKGROUND / FEATURE) | Must | Implementado | [`home.controller.ts`](../../apps/api/src/home/home.controller.ts), [`site-home.entity.ts`](../../packages/database/src/entities/site-home.entity.ts) |
| RF-02 | Bundle `site-content` (definições, páginas, modalidades, FAQ se módulo ligado) | Must | Implementado | [`site-content.controller.ts`](../../apps/api/src/site-content/site-content.controller.ts) |
| RF-03 | Horários, contactos e pessoas (lutadores/treinadores) | Must | Implementado | schedule / contact / people controllers |
| RF-04 | Notícias, eventos, galeria, história, associação e patrocinadores só com módulo ativo (404 se desligado) | Must | Implementado | [`ModuleFlagGuard`](../../apps/api/src/modules/module-flag.guard.ts) |
| RF-05 | Planos de treino públicos informativos (sem checkout) | Should | Implementado | [`plans.controller.ts`](../../apps/api/src/plans/plans.controller.ts) |
| RF-06 | Pedido de inscrição com consentimento, rate limit e honeypot | Must | Implementado | [`enrollments.controller.ts`](../../apps/api/src/enrollments/enrollments.controller.ts) |
| RF-07 | Chat público com IA se `public_chat` ligado | Could | Implementado | [`public-chat.controller.ts`](../../apps/api/src/public-chat/public-chat.controller.ts) |
| RF-08 | Mapa de módulos ativos | Should | Implementado | `GET /api/public/modules` |
| RF-09 | Conteúdo localizado `?lang=` (pt/en/es/fr) | Must | Implementado | [`public-locale.interceptor.ts`](../../apps/api/src/translate/public-locale.interceptor.ts) |
| RF-10 | Política de privacidade | Must | Implementado | página `/privacidade` |
| RF-11 | Menu de navegação público a partir de `NavItem` | Must | Implementado | [`nav.controller.ts`](../../apps/api/src/nav/nav.controller.ts) |

### 1.2 Conteúdos e traduções

| ID | Requisito | MoSCoW | Estado | Evidência |
| --- | --- | --- | --- | --- |
| RF-12 | Editor gere home, definições, páginas, contactos, modalidades, horários e pessoas | Must | Implementado | controllers `/api/admin/*` |
| RF-13 | Editor gere entidades por módulo (eventos, notícias, galeria, FAQ, associação, história, patrocinadores) com GET por id | Must | Implementado | módulos CMS |
| RF-14 | Carregamento media via URL pré-assinada | Must | Implementado | [`media.controller.ts`](../../apps/api/src/media/media.controller.ts) |
| RF-15 | Traduções manuais e DeepL; precedência manual → DeepL fresco → DeepL live → PT | Must | Implementado | [`content-translation.resolver.ts`](../../apps/api/src/content-translations/content-translation.resolver.ts) |
| RF-16 | Assistente admin (IA) se `admin_assistant` ligado | Could | Implementado | [`admin-assistant.controller.ts`](../../apps/api/src/admin-assistant/admin-assistant.controller.ts) |
| RF-17 | Copy do backoffice em português simples (sem jargão EN/BR) | Should | Implementado | [`admin-plain-pt.spec.ts`](../../apps/web/src/lib/admin-plain-pt.spec.ts), [`ux-checklist.md`](../ux-checklist.md) |

### 1.3 Atletas e sócios

| ID | Requisito | MoSCoW | Estado | Evidência |
| --- | --- | --- | --- | --- |
| RF-18 | Admin gere inscritos (CRUD, estado, retry email, RGPD export/erase) | Must | Implementado | enrollments admin |
| RF-19 | Converter inscrição em atleta (`Member`) | Must | Implementado | `convert-to-athlete` |
| RF-20 | CRUD de membros com filtros, histórico e export CSV | Must | Implementado | [`members.controller.ts`](../../apps/api/src/members/members.controller.ts) |
| RF-21 | Adicionar/remover modalidades do atleta (`MemberModality`) | Must | Implementado | members + MemberModality |
| RF-22 | Reativar atleta e gerar cobranças conforme regras de faturação | Must | Implementado | [`billing-automation.service.ts`](../../apps/api/src/billing/billing-automation.service.ts) |

### 1.4 Faturação

| ID | Requisito | MoSCoW | Estado | Evidência |
| --- | --- | --- | --- | --- |
| RF-23 | Grupos de preço e ligação modalidade → grupo; taxa de inscrição em `BillingSettings` | Must | Implementado | [`billing-settings.controller.ts`](../../apps/api/src/billing/billing-settings.controller.ts) |
| RF-24 | Geração / *ensure* de cobranças mensais e de quotas (idempotente) | Must | Implementado | charges + faturação automática |
| RF-25 | Job diário 06:00 Europe/Lisbon `ensure-all-monthly` (BullMQ) | Must | Implementado | [`billing-monthly.scheduler.ts`](../../apps/api/src/billing/billing-monthly.scheduler.ts) |
| RF-26 | Listar, resumir, exportar cobranças; override com motivo; waive; one-off; editar vencimento; eliminar se sem pagamentos | Must | Implementado | [`charges.controller.ts`](../../apps/api/src/charges/charges.controller.ts) |
| RF-27 | Registar pagamento numa cobrança (parcial permitido; excesso rejeitado) | Must | Implementado | [`charges.service.ts`](../../apps/api/src/charges/charges.service.ts) |
| RF-28 | Pagamento *lump-sum* por membro com alocação oldest-first sob `FOR UPDATE` | Must | Implementado | `POST .../charges/pay-member` |
| RF-29 | Editar / anular pagamentos com recálculo do estado da cobrança | Must | Implementado | [`payments.controller.ts`](../../apps/api/src/payments/payments.controller.ts) |
| RF-30 | Lembretes de email disparados manualmente se `email_reminders` | Should | Implementado | [`reminders.controller.ts`](../../apps/api/src/reminders/reminders.controller.ts) |
| RF-31 | Planos TRAINING / MEMBERSHIP | Should | Implementado | plans |
| RF-32 | Valores monetários em cêntimos; datas de negócio em Lisboa | Must | Implementado | [`billing.utils.ts`](../../apps/api/src/billing/billing.utils.ts) |

### 1.5 Utilizadores e segurança

| ID | Requisito | MoSCoW | Estado | Evidência |
| --- | --- | --- | --- | --- |
| RF-33 | Início de sessão com palavra-passe/chave de acesso; registo público desativado | Must | Implementado | [`auth.ts`](../../apps/api/src/auth/auth.ts) |
| RF-34 | Sessão `GET /api/me` e perfil admin `/api/admin/me` | Must | Implementado | me controllers |
| RF-35 | Alterar palavra-passe; `mustChangePassword` bloqueia backoffice | Must | Implementado | change-password |
| RF-36 | Repor palavra-passe com rate limits e resposta genérica | Must | Implementado | [`password-reset-throttle.ts`](../../apps/api/src/auth/password-reset-throttle.ts) |
| RF-37 | Super Admin gere utilizadores e papéis | Must | Implementado | [`users.controller.ts`](../../apps/api/src/users/users.controller.ts) |
| RF-38 | Utilizador desativado não inicia sessão | Must | Implementado | `user.active` |
| RF-39 | Auditoria de ações relevantes | Must | Implementado | [`audit.controller.ts`](../../apps/api/src/audit/audit.controller.ts) |

### 1.6 Módulos e plataforma

| ID | Requisito | MoSCoW | Estado | Evidência |
| --- | --- | --- | --- | --- |
| RF-40 | Super Admin liga/desliga `ModuleFlag` | Must | Implementado | [`modules.controller.ts`](../../apps/api/src/modules/modules.controller.ts) |
| RF-41 | Health e ready (Postgres, Redis, S3 no ready) | Must | Implementado | [`health.controller.ts`](../../apps/api/src/health/health.controller.ts) |

### 1.7 Fora de âmbito (não são RF a implementar neste documento)

- Portal do atleta/sócio.
- Pagamento online automático.
- Graduações/cintos e seguros como entidades.
- Cron automático de lembretes (hoje só disparo manual RF-30).

---

## 2. Requisitos não funcionais

| ID | Categoria | Requisito | Estado |
| --- | --- | --- | --- |
| RNF-01 | Segurança | Helmet, validação DTO, limites de body, Better Auth, `AdminGuard` + `RolesGuard` | Implementado |
| RNF-02 | Segurança | Rate limiting (início de sessão, inscrição, chat, traduções, reposição de palavra-passe) | Implementado |
| RNF-03 | Segurança | Chaves de acesso; palavra-passe mín. 12; `mustChangePassword` | Implementado |
| RNF-04 | Segurança | Carregamentos só por *presign*; MIME/pastas controlados | Implementado |
| RNF-05 | Desempenho | Cache Redis de payloads públicos; *tags* Next.js; invalidação após gravações admin | Implementado |
| RNF-06 | Disponibilidade | `GET /api/health` e `/api/ready`; filas BullMQ | Implementado |
| RNF-07 | Acessibilidade | Formulários e UI admin orientados a WCAG AA (labels, foco, `aria-*`); erros por campo com `aria-invalid` | Implementado nos formulários da [`ux-checklist.md`](../ux-checklist.md) (todos OK); sem auditoria WCAG externa |
| RNF-08 | i18n | Público pt/en/es/fr; PT como fonte | Implementado |
| RNF-09 | Privacidade / RGPD | Consentimento inscrição; export/erase; campos sensíveis só Admin | Implementado |
| RNF-10 | Auditoria | `AuditLog` em operações de faturação e clube | Implementado |
| RNF-11 | Custo | Stack alinhada a *free-tier* / VPS único (Coolify); DeepL/LLM opcionais | Implementado (ops) |
| RNF-12 | Manutenção | Monorepo pnpm + Turborepo; migrações TypeORM versionadas | Implementado |
| RNF-13 | Testes | Pisos de cobertura API: lines 91%, statements 89%, functions 89%, branches 75%; web: global 54/53/48/50%, `src/lib` 88/87/90/82%, `src/hooks` 82/82/81/77% e `src/app/admin` 29/29/26/26% (lines/statements/functions/branches) | Implementado — [`api`](../../apps/api/vitest.config.ts) e [`web`](../../apps/web/vitest.config.ts) `vitest.config.ts` |
| RNF-14 | Modularidade | Módulo desligado → 404 público / 403 admin | Implementado |
| RNF-15 | Observabilidade | Sentry opcional via DSN | Parcial (opcional) |

---

## 3. Regras de negócio (amostra)

### RN-01 — Preço mensal do atleta

Fonte: [`pricing.ts`](../../packages/shared/src/pricing.ts) (`calculateMonthlyFeeCents`).

1. Consideram-se apenas modalidades **ativas** do atleta cujo `PriceGroup` está ligado e não pendente de confirmação.
2. Agrupam-se por grupo de preço distinto (`priceGroupId`).
3. O grupo mais caro (`monthlyPriceCents` máximo) contribui com o seu `monthlyPriceCents`.
4. Cada outro grupo distinto contribui com `addOnPriceCents ?? monthlyPriceCents`.
5. Se não houver nenhum grupo elegível, o valor sugerido é **0** (não se cria cobrança mensal automática).

---

## 4. Tabela de rastreabilidade (amostra crítica)

| RF | Módulo / ficheiro principal | Testes representativos |
| --- | --- | --- |
| RF-01 | `apps/api/src/home`, `apps/web` home-hero | home specs + web hero |
| RF-06 | `apps/api/src/enrollments` | enrollments `*.spec.ts` |
| RF-15 | `content-translations`, `translate` | content-translation specs |
| RF-20–22 | `members`, `billing-automation` | members + billing specs |
| RF-25 | `billing-monthly.scheduler` | billing / smart-billing specs |
| RF-27–28 | `charges.service` | charges + `billing-concurrency.pg.spec.ts` |
| RF-33–37 | `auth`, `users` | auth / users / me specs |
| RF-17 | `apps/web/src/lib/admin-plain-pt.spec.ts` | o próprio *guard* |
| Modelo | `packages/database` entities | `migrations.spec.ts`, *engenharia-doc-sync* |

Lista completa de *specs*: ver [09-testes-e-qualidade.md](09-testes-e-qualidade.md).
