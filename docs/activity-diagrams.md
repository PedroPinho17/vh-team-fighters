# Diagramas de atividades — VH Team Fighters

Documento de engenharia: fluxos reais extraídos de `apps/api` e `apps/web`.  
Os diagramas usam Mermaid *flowchart* (losangos = decisões), porque o GitHub renderiza bem este formato.

**Como ler:** cada nó é uma acção ou estado; as setas mostram a ordem; os ramos *Sim/Não* e os caminhos a vermelho conceptual (`Erro`) são fluxos alternativos.

Casos de uso relacionados: [`requirements.md`](./requirements.md) (UC-01, UC-02, UC-03).

---

## 1. Pedido de inscrição e conversão em membro

**Porquê este fluxo:** é o caminho de negócio Visitante → Admin → Sócio/Atleta (sem login).  
**Código:** `EnrollmentsService.create`, `EnrollmentEmailProcessor`, `MembersService.convertEnrollment`.

```mermaid
flowchart TD
  Start([Início]) --> Flag{Módulo enrollments<br/>activo?}
  Flag -->|Não| Closed[UI: inscrições fechadas<br/>API 404]
  Closed --> EndFail([Fim — sem inscrição])

  Flag -->|Sim| Form[Visitante preenche formulário<br/>em /contactos + consentimento]
  Form --> Submit[POST /api/public/enrollments]
  Submit --> Honeypot{Campo honeypot<br/>website preenchido?}
  Honeypot -->|Sim| FakeOk[Resposta ok ignorada<br/>sem gravar]
  FakeOk --> EndFail

  Honeypot -->|Não| Rate{Rate limit IP<br/>OK? ≤5 / 15 min}
  Rate -->|Não| TooMany[HTTP 429]
  TooMany --> EndFail

  Rate -->|Sim| Save[Gravar Enrollment<br/>status NEW + consentAt]
  Save --> Queue[Enfileirar email BullMQ]
  Queue --> Worker[Worker SMTP envia<br/>aviso a ENROLLMENT_NOTIFY_TO]
  Worker --> MailOk{Envio OK?}
  MailOk -->|Sim| Sent[status ← SENT]
  MailOk -->|Não| Failed[status ← FAILED]
  Sent --> AdminInbox[Admin vê inscrição<br/>em /admin/enrollments]
  Failed --> Retry{Admin faz retry?}
  Retry -->|Sim| Queue
  Retry -->|Não| AdminInbox

  AdminInbox --> Decide{"Converter em atleta<br/>(opcionalmente sócio)?"}
  Decide -->|Não| Keep[Manter / marcar HANDLED<br/>ou erase RGPD]
  Keep --> EndAlt([Fim — sem Member])

  Decide -->|Sim| Auth{Admin autenticado<br/>+ módulos payments/membership?}
  Auth -->|Não| Denied[401 / 403 / ecrã oculto]
  Denied --> EndFail2([Fim — conversão recusada])

  Auth -->|Sim| Already{Já existe Member<br/>com este enrollmentId?}
  Already -->|Sim| Conflict[HTTP 409]
  Conflict --> EndFail2

  Already -->|Não| Tx[Transacção: criar Member ACTIVE<br/>+ Enrollment HANDLED]
  Tx --> Audit[AuditLog ENROLLMENT_CONVERTED]
  Audit --> EndOk([Fim — ficha gerida pelo Admin<br/>em nome do Sócio/Atleta])
```

**Pontos de aprendizagem**

| Conceito | Onde aparece |
| --- | --- |
| Decisão / ramo alternativo | Honeypot, rate limit, email OK/FAILED, converter ou não |
| Partição de responsabilidades | Visitante só cria `Enrollment`; Admin cria `Member` |
| Actor sem sistema | Sócio/Atleta só existe depois da conversão e **não** entra no diagrama como nadador |

---

## 2. Gerar cobrança e registar pagamento

**Porquê este fluxo:** núcleo do billing manual (sem gateway online, sem cron — ver RNF-11).  
**Código:** `ChargesService.generate`, `ChargesService.recordPayment`, `enqueueReceipt`.

```mermaid
flowchart TD
  Start([Início — Admin no backoffice]) --> Billing{Módulo payments<br/>e/ou membership activo?}
  Billing -->|Não| NoMod[403 / navegação oculta]
  NoMod --> EndX([Fim])

  Billing -->|Sim| NeedGen{Cobranças do período<br/>já existem?}
  NeedGen -->|Não| Gen[POST /api/admin/charges/generate<br/>kind + period]
  Gen --> Active[Seleccionar Members ACTIVE<br/>com plano do kind]
  Active --> Skip{Plano activo e<br/>ciclo compatível?}
  Skip -->|Não| SkipRow[Ignorar membro]
  Skip -->|Sim| Insert[INSERT Charge PENDING<br/>ON CONFLICT DO NOTHING]
  SkipRow --> More{Mais membros?}
  Insert --> More
  More -->|Sim| Active
  More -->|Não| AuditGen[AuditLog CHARGES_GENERATED]
  AuditGen --> Pick
  NeedGen -->|Sim| Pick[Admin escolhe Charge<br/>em /admin/pagamentos]

  Pick --> Action{Acção?}
  Action -->|Perdoar waive| WaiveCheck{Já tem pagamentos?}
  WaiveCheck -->|Sim| WaiveBlock[Rejeitar waive]
  WaiveBlock --> Pick
  WaiveCheck -->|Não| WaiveOk[status ← WAIVED + auditoria]
  WaiveOk --> EndWaive([Fim — dispensada])

  Action -->|Registar pagamento| Lock[Lock pessimista da Charge]
  Lock --> Found{Charge existe?}
  Found -->|Não| NF[404]
  NF --> EndX

  Found -->|Sim| Status{Estado?}
  Status -->|PAID| ErrPaid[409 já paga]
  Status -->|WAIVED| ErrWaived[409 dispensada]
  ErrPaid --> EndX
  ErrWaived --> EndX

  Status -->|PENDING / PARTIAL| Amount{amountCents ≤ restante<br/>e > 0?}
  Amount -->|Não| BadAmt[400 valor inválido]
  BadAmt --> EndX

  Amount -->|Sim| PayTx[Transacção: gravar Payment<br/>+ actualizar Charge PARTIAL/PAID<br/>+ AuditLog PAYMENT_RECORDED]
  PayTx --> RemFlag{email_reminders<br/>activo?}
  RemFlag -->|Não| Done([Fim — pagamento registado])
  RemFlag -->|Sim| Enq[Enfileirar recibo]
  Enq --> EnqOk{Enqueue OK?}
  EnqOk -->|Sim| Done
  EnqOk -->|Não| Warn[Log WARN — pagamento<br/>já commitado]
  Warn --> Done
```

**Pontos de aprendizagem**

| Conceito | Onde aparece |
| --- | --- |
| Decisão em diamante | Gerar vs já existir; waive vs pagar; estados da cobrança |
| Caminho de erro sem desfazer sucesso | Falha ao enfileirar recibo **depois** do commit do pagamento |
| Idempotência | `ON CONFLICT DO NOTHING` na geração de cobranças |
| Manual vs automático | Não há nó “cron”; o Admin inicia a geração (RNF-11) |

---

## 3. Admin cria conteúdo (notícia)

**Porquê este fluxo:** exemplo típico de CMS Editor+/Admin com cache e traduções.  
**Código:** `PostsService.create`, flag `news`, invalidação Redis, `ContentTranslationsService.enqueueStaleDeeplRefresh`.

```mermaid
flowchart TD
  Start([Início]) --> Login{Sessão backoffice<br/>EDITOR / ADMIN / SUPER_ADMIN?}
  Login -->|Não| Redirect[Redirect /admin/login]
  Redirect --> EndAuth([Fim])

  Login -->|Sim| MustPwd{mustChangePassword?}
  MustPwd -->|Sim| ChgPwd["/admin/change-password"]
  ChgPwd --> EndAuth

  MustPwd -->|Não| Flag{Módulo news activo?}
  Flag -->|Não| Hidden[Item de menu oculto<br/>API 403]
  Hidden --> EndMod([Fim])

  Flag -->|Sim| Form[Admin/Editor preenche<br/>título, slug, corpo, published]
  Form --> Post[POST /api/admin/posts]
  Post --> Pub{published = true?}
  Pub -->|Sim| SetDate[Definir publishedAt<br/>agora ou valor do DTO]
  Pub -->|Não| NullDate[publishedAt ← null]
  SetDate --> Save
  NullDate --> Save[Gravar Post]
  Save --> Unique{Slug único?}
  Unique -->|Não| Conflict[409 Slug já existe]
  Conflict --> Form

  Unique -->|Sim| Cache[Invalidar cache Redis<br/>public:posts]
  Cache --> Deepl[Enfileirar refresh DeepL<br/>das traduções do post]
  Deepl --> Public{published?}
  Public -->|Sim| Visible[Visível em /noticias<br/>e GET /api/public/posts]
  Public -->|Não| Draft[Só visível no admin]
  Visible --> EndOk([Fim — conteúdo publicado])
  Draft --> EndOk
```

**Pontos de aprendizagem**

| Conceito | Onde aparece |
| --- | --- |
| Guardas em cadeia | Sessão → password obrigatória → feature flag |
| Decisão de publicação | Rascunho vs público altera `publishedAt` e visibilidade |
| Efeito colateral | Cache + fila de traduções após persistência bem-sucedida |

---

## 4. Correspondência com requisitos

| Diagrama | Casos de uso / RF |
| --- | --- |
| §1 Inscrição + conversão | UC-01, UC-02 · RF-06, RF-20, RF-21 |
| §2 Cobrança + pagamento | UC-03 · RF-24, RF-25, RF-26, RNF-11 |
| §3 Criar notícia | RF-16 (conteúdo com flag `news`) |

---

## 5. Onde ver isto no código

| Fluxo | Ficheiros |
| --- | --- |
| Inscrição | `apps/api/src/enrollments/enrollments.service.ts`, `enrollment.processor.ts` |
| Conversão | `apps/api/src/members/members.service.ts` → `convertEnrollment` |
| Cobranças / pagamentos | `apps/api/src/charges/charges.service.ts` → `generate`, `recordPayment` |
| Notícias | `apps/api/src/posts/posts.service.ts` → `create` |
| UI pública / admin | `apps/web/src/components/enrollment-form.tsx`, `apps/web/src/app/admin/(panel)/` |
