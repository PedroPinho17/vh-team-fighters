# Inventário da API

Base: NestJS em `apps/api`. Prefixo típico `/api`. Better Auth em `/api/auth/*` (não é controller Nest). Guards: AuthGuard, AdminGuard, RolesGuard, ModuleFlagGuard. Locale público: `?lang=` via PublicLocaleInterceptor.

## 1. Saúde

| Método | Rota | Auth | Propósito |
| --- | --- | --- | --- |
| GET | `/api/health` | — | Liveness (Postgres + Redis) |
| GET | `/api/ready` | — | Readiness (+ S3 quando exigido) |

Controller: [`health.controller.ts`](../../apps/api/src/health/health.controller.ts).

## 2. Autenticação e perfil

| Método | Rota | Guard / roles | DTO | Propósito |
| --- | --- | --- | --- | --- |
| * | `/api/auth/*` | Better Auth | — | Login, sessão, reset, passkeys |
| GET | `/api/me` | AuthGuard | — | Utilizador da sessão |
| GET | `/api/admin/me` | AdminGuard; SA/ADMIN/EDITOR | — | Perfil backoffice |
| PATCH | `/api/admin/me` | idem | UpdateProfileDto | Nome / avatar |
| GET | `/api/admin/me/auth-methods` | idem | — | Password vs passkeys |
| POST | `/api/admin/me/passkeys/registered` | idem | PasskeyAddedDto | Após registo passkey |
| PATCH | `/api/admin/me/passkeys/:id` | idem | RenamePasskeyDto | Renomear |
| DELETE | `/api/admin/me/passkeys/:id` | idem | — | Apagar passkey |
| POST | `/api/admin/me/change-password` | AuthGuard + roles | ChangePasswordDto | Alterar password |

## 3. Utilizadores e módulos (admin)

| Método | Rota | Roles | Propósito |
| --- | --- | --- | --- |
| CRUD | `/api/admin/users` | SUPER_ADMIN | Gestão de utilizadores |
| POST | `/api/admin/users/:id/reset-password` | SUPER_ADMIN | Password temporária |
| GET | `/api/public/modules` | — | Mapa de flags |
| GET/PATCH | `/api/admin/modules` | SUPER_ADMIN | Listar / togglar |

## 4. Público CMS

| Método | Rota | Módulo | Propósito |
| --- | --- | --- | --- |
| GET | `/api/public/home` | — | Homepage |
| GET | `/api/public/site-content` | — | Bundle definições/páginas/modalidades/FAQ |
| GET | `/api/public/nav` | — | Menu |
| GET | `/api/public/contact` | — | Contactos |
| GET | `/api/public/schedule` | — | Horários |
| GET | `/api/public/people` | — | Pessoas (`role`) |
| GET | `/api/public/plans` | — | Planos públicos |
| GET | `/api/public/events` | events | Eventos |
| GET | `/api/public/posts` | news | Notícias |
| GET | `/api/public/gallery` | gallery | Galeria |
| GET | `/api/public/history` | history | História |
| GET | `/api/public/associacao` | association | Associação |
| GET | `/api/public/sponsors` | sponsors | Patrocinadores |
| POST | `/api/public/enrollments` | enrollments | Pedido inscrição (rate limit IP) |
| POST | `/api/public/chat` | public_chat | Chat IA (rate limit) |

## 5. Admin CMS (resumo)

Papéis tipicamente SUPER_ADMIN, ADMIN, EDITOR (excepto onde indicado). DTOs `Upsert*` / `Update*`.

| Área | Rotas base | Notas |
| --- | --- | --- |
| Home | `/api/admin/home` | GET/PUT UpdateHomeDto |
| Site / páginas | `/api/admin/site-settings`, pages | |
| Contact | `/api/admin/contact` | |
| Modalities | `/api/admin/modalities` | |
| Schedule | `/api/admin/schedule` | |
| People | `/api/admin/people` | |
| Events / posts / gallery / faq | `/api/admin/...` | ModuleFlag |
| Associação / sponsors / history | `/api/admin/...` | ModuleFlag; DELETE sponsors: SA/ADMIN |
| Nav | `/api/admin/nav` | SA/ADMIN |
| Media | `POST /api/admin/media/presign` | PresignDto |
| Translations | `/api/admin/translations*` | manual + DeepL generate |
| Translate preview | `POST /api/admin/translate` | sem escrever cache |
| Assistant | `POST /api/admin/assistant/query` | módulo admin_assistant |

## 6. Inscrições, membros, planos

| Método | Rota | Roles | Propósito |
| --- | --- | --- | --- |
| Admin CRUD | `/api/admin/enrollments` | SA/ADMIN | Inclui status, retry, GDPR |
| POST | `/api/admin/enrollments/:id/convert-to-athlete` | SA/ADMIN | Conversão |
| CRUD | `/api/admin/members` | SA/ADMIN | Atletas/sócios + export |
| CRUD | `/api/admin/plans` | SA/ADMIN (público GET TRAINING) | Planos |

## 7. Faturação

Roles SUPER_ADMIN / ADMIN. Módulos `payments` / `membership` enforce nos serviços.

| Método | Rota | DTO | Propósito |
| --- | --- | --- | --- |
| GET/PUT | `/api/admin/billing-settings` | PutBillingSettingsDto | Taxa inscrição, flags |
| CRUD | `/api/admin/price-groups` | Upsert/Patch | Grupos de preço |
| PATCH | `/api/admin/billing-settings/modalities/:modalityId/price-group` | | Ligar modalidade |
| POST | `/api/admin/charges/generate` | GenerateChargesDto | Batch idempotente |
| POST | `/api/admin/charges/ensure-monthly` | EnsureMonthlyDto | Ensure mês |
| POST | `/api/admin/charges/pay-member` | RecordMemberPaymentDto | Lump-sum |
| GET | `/api/admin/charges` | filtros | Lista |
| GET | `/api/admin/charges/summary` | | Resumo |
| GET | `/api/admin/charges/export` | | CSV/PDF |
| POST | `/api/admin/charges/one-off` | CreateOneOffChargeDto | Avulsa |
| PATCH | `/api/admin/charges/:id` | UpdateChargeDto | Vencimento |
| DELETE | `/api/admin/charges/:id` | | Se sem pagamentos |
| PATCH | `/api/admin/charges/:id/override` | OverrideChargeAmountDto | Valor + motivo |
| PATCH | `/api/admin/charges/:id/waive` | WaiveChargeDto | Dispensar |
| POST | `/api/admin/charges/:id/payments` | RecordPaymentDto | Pagamento |
| GET/PATCH/DELETE | `/api/admin/payments` | UpdatePaymentDto | Lista / editar / anular |
| POST | `/api/admin/reminders/run` | RunRemindersDto | Lembretes manuais |
| GET | `/api/admin/audit-logs` | | Auditoria (SA/ADMIN) |

## 8. Rate limits (resumo)

| Âmbito | Limite | Ficheiro |
| --- | --- | --- |
| Sign-in/up | 20 / 15 min / IP | [`main.ts`](../../apps/api/src/main.ts) |
| Better Auth global | 100 / 60s | auth.ts |
| Reset password endpoint | 5/300s e 5/60s | auth.config.ts |
| Reset por email | 3 / 15 min | password-reset-throttle.ts |
| Enrollments públicos | 5 / 15 min / IP | enrollments.service.ts |
| Admin translate | 20 / 10 min / user | translate.controller.ts |
| Generate translations | 30 / 10 min / user | content-translations.controller.ts |
| Admin assistant | 20 / 10 min / user | admin-assistant.service.ts |
| Public chat IP | 10 / 10 min | public-chat.service.ts |
| Public chat diário | default 300 / dia | PUBLIC_CHAT_DAILY_LIMIT |

Nota: o *helper* `clientIp` em rate-limit Nest **não** parseia `X-Forwarded-For` (usa `req.ip` com `trust proxy`); Better Auth usa header `x-forwarded-for` — ver [10-seguranca.md](10-seguranca.md).
