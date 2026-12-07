# Diagramas de atividade

Diagramas Mermaid derivados do código. Aqui focam-se os fluxos pedidos para o estado atual (faturação inteligente, i18n, auth, cache), mais inscrição → conversão e publicação CMS.

## 1. Job diário de cobranças (06:00 Europe/Lisbon)

Fontes: [`billing-monthly.scheduler.ts`](../../apps/api/src/billing/billing-monthly.scheduler.ts), [`billing-automation.service.ts`](../../apps/api/src/billing/billing-automation.service.ts).

```mermaid
flowchart TD
  A[Cron 0 6 * * * Europe/Lisbon] --> B[Enfileira job ensure-all-monthly]
  B --> C{Módulo payments ativo?}
  C -->|Não| Z[Termina sem ação]
  C -->|Sim| D[Lista atletas ACTIVE]
  D --> E[Para cada atleta: ensure mensalidade mês Lisboa]
  E --> F[Calcula suggestedMonthly via PriceGroup]
  F --> P{BillingSettings.prorateFirstMonth e período = mês Lisboa atual?}
  P -->|Sim| PR[Aplica prorata na suggestedAmount / prorationRatio]
  P -->|Não| G
  PR --> G{Valor sugerido > 0?}
  G -->|Não| H[Salta criação]
  G -->|Sim| I[INSERT Charge MONTHLY orIgnore / ON CONFLICT DO NOTHING]
  I --> J{Linha inserida?}
  J -->|Não| K[Já existia - idempotente]
  J -->|Sim| L[Cobrança nova PENDING]
  E --> TC{Erro por atleta?}
  TC -->|Sim| FAIL[failed++ e Sentry - continua loop]
  TC -->|Não| M
  H --> M{Mais atletas?}
  K --> M
  L --> M
  FAIL --> M
  M -->|Sim| E
  M -->|Não| AUD[AuditLog CHARGES_GENERATED created/skipped/failed]
  AUD --> N[Fim]
```

## 2. Alocação de pagamento (oldest-first, FOR UPDATE)

Fonte: [`charges.service.ts`](../../apps/api/src/charges/charges.service.ts) (`recordPayment`, `recordMemberPayment`).

```mermaid
flowchart TD
  A[Admin regista pagamento] --> B{Uma cobrança ou lump-sum membro?}
  B -->|Uma| C[SELECT Charge FOR UPDATE]
  B -->|Membro| D[SELECT cobranças abertas do memberId FOR UPDATE]
  D --> E["Ordena dueDate ASC; REGISTRATION antes MONTHLY; id"]
  C --> F{amountCents > em dívida?}
  E --> G{amountCents > soma em dívida?}
  F -->|Sim| R[Rejeita excesso]
  G -->|Sim| R
  F -->|Não| H[INSERT Payment]
  G -->|Não| I[Aloca fatia a cada cobrança até esgotar]
  H --> J[Recalcula status PAID ou PARTIAL]
  I --> J
  J --> K[Commit + audit + fila recibo se aplicável]
```

## 3. Precedência de leitura de tradução

Fonte: [`content-translation.resolver.ts`](../../apps/api/src/content-translations/content-translation.resolver.ts), [`translate.service.ts`](../../apps/api/src/translate/translate.service.ts).

```mermaid
flowchart TD
  A[Pedido público lang ≠ pt] --> B{Override manual ContentTranslation?}
  B -->|Sim| M[Usa valor manual]
  B -->|Não| C{Linha DeepL com sourceHash atual?}
  C -->|Sim| D[Usa DeepL em BD]
  C -->|Não| E[Chama TranslateService / TranslationCache]
  E --> ERR{DeepL indisponível erro timeout 2500ms ou sem chave?}
  ERR -->|Sim| PT[Fallback texto PT - não grava tradução]
  ERR -->|Não| OK[Resposta traduzida imediata ao cliente]
  OK --> BG[Em background: INSERT orIgnore ou UPDATE linha deepl antiga]
  BG --> Z[Resposta localizada]
  D --> Z
  M --> Z
  PT --> Z
```

Nunca se persiste português como linha de tradução (`locale` en/es/fr).

## 4. Repor palavra-passe com rate limits

Fontes: [`auth.config.ts`](../../apps/api/src/auth/auth.config.ts), [`password-reset-throttle.ts`](../../apps/api/src/auth/password-reset-throttle.ts), middleware `mountAuthIpMiddleware`.

```mermaid
flowchart TD
  A[Pedido request-password-reset] --> B{Limite IP Better Auth 5/300s?}
  B -->|Excedido| IP429[HTTP 429]
  B -->|OK| C{Limite Redis por email 3/15 min?}
  C -->|Excedido| G[Corpo genérico de sucesso]
  C -->|OK| D[Envia email se conta existir]
  D --> G
  G --> E[Utilizador abre token]
  E --> F{Limite reset-password IP 5/60s?}
  F -->|Excedido| IP429b[HTTP 429]
  F -->|OK| H["Nova palavra-passe ≥ 12"]
  H --> I[Revoga sessões]
  I --> J[Início de sessão possível]
```

O limite **por IP** (Better Auth) responde com **HTTP 429** — o cliente vê bloqueio temporário, não a mensagem genérica de «se existir conta enviamos email». Só o limite **por email** (Redis) devolve sempre o mesmo corpo genérico de sucesso, para o tempo de resposta não revelar se o endereço está registado. Um 429 por IP **não** confirma nem nega a existência de uma conta: afeta qualquer pedido daquele IP, com ou sem utilizador válido.

## 5. Guardar no admin → revalidação em 4 línguas

Fontes: [`use-admin-save.ts`](../../apps/web/src/hooks/use-admin-save.ts), [`revalidate-site.ts`](../../apps/web/src/lib/revalidate-site.ts); invalidação Redis na API.

```mermaid
flowchart TD
  A[Editor guarda conteúdo PT] --> B[API persiste entidade]
  B --> C[Apaga chaves Redis públicas afetadas]
  C --> D{Resposta inclui tags?}
  D -->|Só content-translations| E[Web useAdminSave chama revalidateSite após API]
  D -->|Outros CMS| F[Sem tags na resposta - só Redis]
  E --> G[revalidateTag por tag - pt/en/es/fr]
  B --> H[Enfileira content-translation-refresh debounce 5s]
  H --> I[Atualiza DeepL stale para en/es/fr]
```

As *tags* Next são escolhidas na página admin (`useAdminSave` → Server Action `revalidateSite`, que valida a sessão de backoffice). A API **apenas** invalida Redis nos serviços CMS; **só** as mutações de `/api/admin/translations` devolvem `tags` no JSON para o cliente revalidar.

## 6. Pedido de inscrição e conversão em membro

Fontes: [`enrollments.service.ts`](../../apps/api/src/enrollments/enrollments.service.ts), [`members.service.ts`](../../apps/api/src/members/members.service.ts) (`convertEnrollment`).

```mermaid
flowchart TD
  Start([Início]) --> Flag{Módulo enrollments ativo?}
  Flag -->|Não| Closed[API 404]
  Flag -->|Sim| Form[Visitante POST /api/public/enrollments]
  Form --> Honeypot{Honeypot preenchido?}
  Honeypot -->|Sim| FakeOk[Ok silencioso sem gravar]
  Honeypot -->|Não| Rate{Rate limit IP OK?}
  Rate -->|Não| TooMany[HTTP 429]
  Rate -->|Sim| Save[Enrollment NEW + consentAt]
  Save --> Queue[Email BullMQ à equipa]
  Queue --> Admin[Admin revê /admin/enrollments]
  Admin --> Decide{Converter em atleta?}
  Decide -->|Não| Keep[HANDLED ou RGPD]
  Decide -->|Sim| Conv[POST convert-to-athlete]
  Conv --> Member[Member ACTIVE + Enrollment HANDLED + copia fullName email phone]
  Member --> Bill[ensureAthleteOnCreate cobranças iniciais]
  Bill --> EndOk([Fim])
```

## 7. Admin publica notícia (CMS)

Fonte: [`posts.service.ts`](../../apps/api/src/posts/posts.service.ts); módulo `news`.

```mermaid
flowchart TD
  Start([Início]) --> Login{Sessão EDITOR+ e mustChangePassword ok?}
  Login -->|Não| EndAuth([Fim])
  Login -->|Sim| Flag{Módulo news ativo?}
  Flag -->|Não| Hidden[403 / menu oculto]
  Flag -->|Sim| Post[POST /api/admin/posts]
  Post --> Pub{published = true?}
  Pub -->|Sim| SetDate[publishedAt definido]
  Pub -->|Não| Draft[publishedAt null]
  SetDate --> Save[Gravar Post]
  Draft --> Save
  Save --> Redis[Invalidar Redis public:posts]
  Redis --> Deepl[Job debounced content-translation-refresh]
  Deepl --> Visible{published?}
  Visible -->|Sim| Public[GET /api/public/posts e /noticias]
  Visible -->|Não| AdminOnly[Só admin]
  Public --> EndOk([Fim])
```

Gravações de post via painel de traduções seguem §5 quando a API devolve `tags`.