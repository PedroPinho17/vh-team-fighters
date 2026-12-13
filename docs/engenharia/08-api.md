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
| * | `/api/auth/*` | Better Auth | — | Início de sessão, sessão, reposição, chaves de acesso, segundo fator (`/two-factor/enable`, `verify-totp`, `verify-backup-code`, `generate-backup-codes`; `disable` recusado a SA/ADMIN/PRESIDENT) |
| GET | `/api/me` | AuthGuard | — | Utilizador da sessão |
| GET | `/api/admin/me` | AdminGuard; SA/ADMIN/EDITOR | — | Perfil backoffice |
| PATCH | `/api/admin/me` | idem | UpdateProfileDto | Nome / avatar |
| GET | `/api/admin/me/auth-methods` | idem; também sem segundo fator | — | Palavra-passe, chaves de acesso, `twoFactorEnabled` e `secondFactor` (`setup` / `verify` / null) |
| POST | `/api/admin/me/two-factor/enabled` | idem; também sem segundo fator | — | Regista no `AuditLog` a ativação do segundo fator (404 se não estiver ativo) |
| POST | `/api/admin/me/passkeys/registered` | idem; também sem segundo fator | PasskeyAddedDto | Após registo de chave de acesso |
| PATCH | `/api/admin/me/passkeys/:id` | idem | RenamePasskeyDto | Renomear |
| DELETE | `/api/admin/me/passkeys/:id` | idem | — | Apagar passkey |
| POST | `/api/admin/me/change-password` | AuthGuard + roles | ChangePasswordDto | Alterar palavra-passe |
| GET | `/api/admin/me/push` | AdminGuard; SA/ADMIN/EDITOR | — | «Notificações no dispositivo»: ligado no servidor (chaves VAPID), chave pública e os meus dispositivos |
| POST | `/api/admin/me/push/subscribe` | idem | PushSubscribeDto | Guarda o dispositivo (só serviços de push conhecidos; máx. 10 por utilizador) |
| POST | `/api/admin/me/push/unsubscribe` | idem | PushUnsubscribeDto | Remove um dispositivo meu |
| POST | `/api/admin/me/push/test` | idem | — | Notificação de teste para os meus dispositivos; 5 por 10 min; 503 sem chaves VAPID |

## 3. Utilizadores e módulos (admin)

| Método | Rota | Roles | Propósito |
| --- | --- | --- | --- |
| CRUD | `/api/admin/users` | SUPER_ADMIN | Gestão de utilizadores |
| POST | `/api/admin/users/:id/reset-password` | SUPER_ADMIN | Palavra-passe temporária |
| POST | `/api/admin/users/:id/two-factor/reset` | SUPER_ADMIN (nunca a própria conta) | Apaga o segundo fator e termina as sessões; 409 se não estiver ativo; `AuditLog` `USER_TWO_FACTOR_RESET` |
| GET | `/api/public/modules` | — | Mapa de flags |
| GET | `/api/admin/modules` | SUPER_ADMIN | Listar módulos |
| PATCH | `/api/admin/modules/:key` | SUPER_ADMIN | Ligar/desligar `ModuleFlag` |

## 4. Público CMS

| Método | Rota | Módulo | Propósito |
| --- | --- | --- | --- |
| GET | `/api/public/home` | — | Homepage |
| GET | `/api/public/site-content` | — | Bundle definições/páginas/modalidades/FAQ |
| GET | `/api/public/nav` | — | Menu |
| GET | `/api/public/contact` | — | Contactos |
| GET | `/api/public/schedule` | — | Horários |
| GET | `/api/public/people` | — | Pessoas (`role`) |
| GET | `/api/public/plans` | — | Tabela de preços: planos de treino públicos com o módulo `plans` ligado; senão os grupos de preços (com as modalidades) |
| GET | `/api/public/modalities/resolve/:slug` | — | Slug atual de uma modalidade (slugs antigos incluídos) para `/modalidades/<slug>` → 301 |
| GET | `/api/public/events` | events | Lista de eventos |
| GET | `/api/public/events/:id` | events | Detalhe de evento |
| GET | `/api/public/posts` | news | Lista de notícias |
| GET | `/api/public/posts/:slug` | news | Detalhe por *slug* (um slug antigo devolve a notícia com o slug novo; o site redireciona) |
| GET | `/api/public/gallery` | gallery | Galeria |
| GET | `/api/public/history` | history | História |
| GET | `/api/public/associacao` | association | Associação |
| GET | `/api/public/sponsors` | sponsors | Patrocinadores |
| POST | `/api/public/enrollments` | enrollments | Pedido inscrição (rate limit IP) |
| POST | `/api/public/chat` | public_chat | Chat IA (rate limit); pode consultar as vistas `assistant_public` ligadas em «Acessos do assistente» (sem SQL na resposta); pode procurar nos documentos Públicos (`procurar_documentos`) e devolve `sources` (`documentId`, `title`, `page`, `url`) das páginas citadas |
| GET | `/api/public/assistant-documents/:id/file` | public_chat | PDF de um documento **Público** (`inline`, `nosniff`, `Cache-Control: public, max-age=300`); Interno ou inexistente → 404. O chat liga para `…/file#page=N` |

## 5. Admin CMS (resumo)

Papéis tipicamente SUPER_ADMIN, ADMIN, EDITOR (exceto onde indicado). DTOs `Upsert*` / `Update*`.

| Área | Rotas base | Notas |
| --- | --- | --- |
| Home | `/api/admin/home` | GET/PUT UpdateHomeDto |
| Site / páginas | `/api/admin/site-settings`, pages | |
| Contact | `/api/admin/contact` | |
| Modalities | `/api/admin/modalities` | |
| Schedule | `/api/admin/schedule` | |
| People | `/api/admin/people` | |
| Events / posts / gallery / faq | `/api/admin/...` | ModuleFlag; `GET /api/admin/posts` e `GET /api/admin/gallery` paginados (ver abaixo) |
| Associação / sponsors / history | `/api/admin/...` | ModuleFlag; DELETE sponsors: SA/ADMIN |
| Nav | `/api/admin/nav` | SA/ADMIN; `PUT /api/admin/nav/reorder` |
| Media | `POST /api/admin/media/presign` | PresignDto |
| Translations | `/api/admin/translations` | `GET` (por entidade), `GET overview`, `GET deepl-status`, `PUT`, `DELETE`, `POST generate` — SA/ADMIN/EDITOR; resposta com `tags` |
| Translate preview | `POST /api/admin/translate` | sem escrever cache |
| Assistant | `POST /api/admin/assistant/query` | módulo admin_assistant; com documentos Interno/Público usa `procurar_documentos` e devolve `sources` das páginas citadas |
| Assistant | `GET /api/admin/assistant/access` | `clube.assistente` (leitura dos acessos por perfil) |
| Assistant | `PUT /api/admin/assistant/access/:scope` | `clube.assistente` + só SUPER_ADMIN; `confirmSensitive` para ligar colunas sensíveis |
| Assistant | `GET /api/admin/assistant/documents` | `clube.assistente` (Super Administrador, Administrador, Presidente; Editor não) — lista dos documentos do assistente |
| Assistant | `POST /api/admin/assistant/documents` | `clube.assistente`; `multipart/form-data` com `name`, `visibility` (`PUBLIC`/`INTERNAL`) e `file` (PDF até 10 MB e 300 páginas; a API confirma a assinatura `%PDF-`, recusa PDFs protegidos e lê o texto de cada página); 413 acima de 10 MB; máx. 100 documentos |
| Assistant | `PATCH /api/admin/assistant/documents/:id` | `clube.assistente`; `name` e/ou `visibility` |
| Assistant | `PUT /api/admin/assistant/documents/:id/file` | `clube.assistente`; troca o PDF (mesmas validações), apaga o ficheiro antigo e volta a ler as páginas |
| Assistant | `DELETE /api/admin/assistant/documents/:id` | `clube.assistente`; apaga as páginas e o ficheiro |
| Assistant | `GET /api/admin/assistant/documents/:id/file` | `clube.assistente`; PDF (`inline`, `Cache-Control: private, no-store`) de qualquer documento, Público ou Interno |

## 6. Inscrições, membros, planos

| Método | Rota | Roles | Propósito |
| --- | --- | --- | --- |
| Admin CRUD | `/api/admin/enrollments` | SA/ADMIN + módulo `enrollments` | Lista e detalhe; a lista aceita `page` e `limit` (omissão 25, máximo 100) e devolve `{ items, total, page, limit }`, mais recentes primeiro. `GET /api/admin/posts` (mais recentes primeiro) e `GET /api/admin/gallery` (pela ordem; inclui `nextSortOrder` para a próxima fotografia) usam o mesmo formato |
| PATCH | `/api/admin/enrollments/:id/status` | SA/ADMIN + `enrollments` | Estado do pedido |
| POST | `/api/admin/enrollments/:id/retry` | SA/ADMIN + `enrollments` | Reenviar email |
| GET | `/api/admin/enrollments/:id/gdpr-export` | SA/ADMIN + `enrollments` | Export JSON |
| POST | `/api/admin/enrollments/:id/gdpr-erase` | SA/ADMIN + `enrollments` | Anonimizar (confirmação) |
| POST | `/api/admin/enrollments/:id/convert-to-athlete` | SA/ADMIN | Conversão |
| CRUD | `/api/admin/members` | SA/ADMIN | Atletas/sócios + export |
| GET | `/api/admin/members/:id/history` | SA/ADMIN | Histórico de auditoria do membro |
| GET | `/api/admin/members/:id/gdpr-export?format=json\|csv` | Área Atletas | Exportação RGPD de tudo o que o clube guarda sobre o membro (auditada) |
| POST | `/api/admin/members/:id/anonymise` | Área Atletas | Anonimização RGPD de um arquivado; `{ confirmName }`; mantém cobranças e pagamentos sem texto livre |
| PUT | `/api/admin/members/:id/publication-consent` | Área Atletas | `{ granted, role?: SELF\|GUARDIAN, by? }`; menor só com `GUARDIAN`; necessária para graduações públicas |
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
| POST | `/api/admin/reminders/run` | RunRemindersDto | Lembretes manuais (módulo `email_reminders`) |
| POST | `/api/admin/notifications/preview` | NotificationPreviewDto | «Enviar notificação»: contagens, quem fica de fora, duplicados (24 h) e exemplo; não envia nada. `pushAvailable` / `pushReachable` dizem se há «Notificação na app» |
| POST | `/api/admin/notifications` | CreateNotificationDto | Cria a notificação: emails para a fila BullMQ, lista do WhatsApp (wa.me) ou mensagem do grupo; com `push: true`, também «Notificação na app» (fila `push-notifications`) para quem tem dispositivo; 10 por 10 min |
| GET | `/api/admin/notifications` | `page`, `limit` | Histórico (com WhatsApp por enviar) |
| GET | `/api/admin/notifications/:id` | | Detalhe com destinatários e ligações wa.me |
| PATCH | `/api/admin/notifications/:id/recipients/:recipientId` | UpdateRecipientStatusDto | WhatsApp: Aberto / Enviado / de volta à fila |
| GET | `/api/admin/emails/templates` | | «Emails»: todos os emails por grupo, Original / Personalizado, ativo, última edição (SUPER_ADMIN, ADMIN) |
| GET | `/api/admin/emails/templates/:key` | | Conteúdo (editado ou original), original, variáveis e variáveis obrigatórias |
| PUT | `/api/admin/emails/templates/:key` | `{ subject, preheader, blocks, signature, enabled? }` | Guarda a versão editada; 400 em pt-PT para variáveis desconhecidas, variáveis obrigatórias em falta, links inseguros ou imagens sem texto alternativo; só os emails de pagamentos podem ser desativados |
| DELETE | `/api/admin/emails/templates/:key` | | «Repor original» (apaga a versão editada) |
| POST | `/api/admin/emails/templates/:key/preview` | `{ content?, layout? }` | Pré-visualização com dados de exemplo (HTML + texto) e os erros do rascunho; não guarda nem envia |
| POST | `/api/admin/emails/templates/:key/test` | `{ content?, layout? }` | «Enviar teste para mim»: só para o email da sessão, assunto com «[TESTE]», fila BullMQ, 5 por 10 min |
| GET / PUT / DELETE | `/api/admin/emails/layout` | EmailLayout | Aparência comum (logótipo, imagem de cabeçalho, cor com contraste mínimo 4,5:1, rodapé, redes sociais, nota legal); DELETE repõe a original |
| POST | `/api/admin/emails/layout/preview` · `/layout/test` | `{ layout }` | Pré-visualização / teste da aparência com um email de exemplo |
| GET | `/api/admin/members/pricing` | `modalityIds`, `planId` | Resumo «Primeiro pagamento» com a mesma prioridade de preço da faturação (manual > plano > modalidades) |
| GET | `/api/admin/audit-logs` | | Auditoria (SA/ADMIN) |

## 8. Rate limits (resumo)

| Âmbito | Limite | Ficheiro |
| --- | --- | --- |
| Início de sessão / registo | 20 / 15 min / IP | [`main.ts`](../../apps/api/src/main.ts) + `clientIp` |
| Better Auth global | 100 / 60s | auth.ts |
| Entrada com chave de acesso (`/passkey/verify-authentication`) | 3 / 10s / IP → **429** (o mesmo que `/sign-in*`) | auth.config.ts |
| Segundo fator (`verify-totp`, `verify-backup-code`, `enable`, `generate-backup-codes`, `disable`) | 5 / 60s | auth.ts |
| Reposição de palavra-passe (IP) | request 5/300s; reset 5/60s → **429** | auth.config.ts + IP em `x-vh-client-ip` |
| Reposição por email | 3 / 15 min (Redis, contagem e TTL atómicos) → corpo genérico | password-reset-throttle.ts |
| Enrollments públicos | 5 / 15 min / IP | enrollments.service.ts |
| Admin translate | 20 / 10 min / user | translate.controller.ts |
| Generate translations | 30 / 10 min / user | content-translations.controller.ts |
| Admin assistant | 20 / 10 min / user | admin-assistant.service.ts |
| Public chat IP | 10 / 10 min | public-chat.service.ts |
| Public chat diário | default 300 / dia | PUBLIC_CHAT_DAILY_LIMIT |

Nota: Express é a única camada que interpreta `X-Forwarded-For` (`TRUST_PROXY_HOPS`, omissão 1). `clientIp(req)` alimenta limites Nest; `mountAuthIpMiddleware` define `x-vh-client-ip` para Better Auth (nunca lê XFF diretamente). Ver [10-seguranca.md](10-seguranca.md) e [`GO_LIVE.md`](../GO_LIVE.md).
