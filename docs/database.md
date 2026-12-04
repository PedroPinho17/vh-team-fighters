# Modelo de dados e normalização — VH Team Fighters

Documento gerado a partir das entidades TypeORM em `packages/database/src/entities/`.  
Convenção Mermaid: `||--o{` = um-para-muitos; `||--o|` = um-para-zero-ou-um; `}o--||` = muitos-para-um.  
§6 reflecte o estado **após** as migrações de integridade `PaymentChargeMemberFk` e `TrainingSlotModalityCanonical`.

---

## 1. Diagrama ER — domínio de sócios e billing

Núcleo financeiro e de membros (o mais importante para 1FN/2FN/3FN).

```mermaid
erDiagram
  Enrollment ||--o| Member : "enrollmentId (único)"
  Plan ||--o{ Member : "trainingPlanId"
  Plan ||--o{ Member : "membershipPlanId"
  Person ||--o{ Member : "personId (opcional)"
  Member ||--o{ MemberModality : "memberId"
  Modality ||--o{ MemberModality : "modalityId"
  Member ||--o{ Charge : "memberId RESTRICT"
  Plan ||--o{ Charge : "planId RESTRICT"
  Charge ||--o{ Payment : "chargeId+memberId CASCADE"
  Member ||--o{ Payment : "memberId RESTRICT (+ FK composta)"
  Charge ||--o{ ReminderLog : "chargeId CASCADE"
  Payment ||--o| ReminderLog : "paymentId SET NULL"

  Enrollment {
    text id PK
    text name
    text email
    text phone
    enum status
    boolean privacyConsent
    timestamp consentAt
    timestamp erasedAt
  }

  Member {
    text id PK
    varchar fullName
    varchar email
    varchar phone
    varchar nif
    date birthDate
    varchar guardianName
    boolean isAthlete
    boolean isMember
    varchar memberNumber UK
    enum status
    text trainingPlanId FK
    text membershipPlanId FK
    text enrollmentId FK, UK
    text personId FK
    text address
    text citizenCardNumber
  }

  Plan {
    text id PK
    varchar name
    enum kind
    enum billingCycle
    int amountCents
    smallint dueDay
    boolean isPublic
    boolean active
  }

  Charge {
    text id PK
    text memberId FK
    text planId FK
    enum kind
    varchar period
    int amountCents
    date dueDate
    enum status
    text waivedReason
  }

  Payment {
    text id PK
    text chargeId FK
    text memberId FK
    int amountCents
    enum method
    timestamp paidAt
    text recordedByUserId
  }

  MemberModality {
    uuid id PK
    text memberId FK
    text modalityId FK
    timestamptz startedAt
    timestamptz endedAt
  }

  Modality {
    text id PK
    text slug UK
    text name
    boolean published
  }

  Person {
    text id PK
    enum role
    text name
    text bio
    text_array titles
    boolean published
  }

  ReminderLog {
    text id PK
    text chargeId FK
    text paymentId FK
    enum type
    varchar recipientEmail
    enum status
  }
```

**Cardinalidades-chave**

| Relação | Cardinalidade | Nota |
| --- | --- | --- |
| Enrollment → Member | 0..1 | `Member.enrollmentId` único |
| Member → Plan (treino / quota) | 0..1 cada | Duas FK opcionais para o mesmo `Plan` |
| Member ↔ Modality | N:N | Via `MemberModality` (soft-end com `endedAt`) |
| Member → Charge | 1:N | `ON DELETE RESTRICT` (histórico financeiro) |
| Charge → Payment | 1:N | FK composta `(chargeId, memberId)` → `Charge(id, memberId)`, `ON DELETE CASCADE` |
| Charge único | `(memberId, planId, period)` | Idempotência da geração |

> **Bloqueio ao nível do serviço (não da BD):** como `Payment.chargeId` é `ON DELETE CASCADE`, a BD apagaria os pagamentos ao apagar uma cobrança. Por isso `ChargesService.remove` (`DELETE /api/admin/charges/:id`) **conta** as linhas de `Payment` (com a cobrança bloqueada `FOR UPDATE`) **antes** de apagar e responde 409 se existirem pagamentos ou se a cobrança estiver `PAID` («Usa «Dispensar» em vez de eliminar»). Nunca confiar no `CASCADE` para limpar pagamentos; não remover esta guarda. O CASCADE continua a aplicar-se a `ReminderLog` (lembretes da cobrança eliminada desaparecem com ela).
>
> **Cobranças avulsas:** `Charge` não tem coluna de descrição/notas, `planId` e `kind` são `NOT NULL` e `period` é `varchar(10)` (parte da UK). Uma cobrança avulsa usa o plano indicado (ou o plano actual do sócio) e um `period` sintético `OO` + 8 hex (ex.: `OO3fa91c07`), que nunca colide com `YYYY-MM`/`YYYY` nem com outras avulsas; a descrição só fica em `AuditLog.metadata` (`CHARGE_CREATED`). Sem migração.

---

## 2. Diagrama ER — autenticação (Better Auth)

```mermaid
erDiagram
  user ||--o{ session : "userId CASCADE"
  user ||--o{ account : "userId CASCADE"
  user ||--o{ passkey : "userId"

  user {
    text id PK
    text name
    text email UK
    boolean emailVerified
    enum role
    boolean mustChangePassword
    boolean active "default true; false = conta desactivada"
  }

  session {
    text id PK
    text token UK
    timestamp expiresAt
    text userId FK
    text ipAddress
  }

  account {
    text id PK
    text accountId
    text providerId
    text userId FK
    text password
  }

  passkey {
    text id PK
    text userId FK
  }

  verification {
    text id PK
    text identifier
    text value
    timestamp expiresAt
  }
```

`verification` não tem FK para `user` (padrão Better Auth: identificação por *identifier*).  
`Payment.recordedByUserId` e `ModuleFlag.updatedBy` referenciam utilizadores **sem** relação TypeORM / FK na BD (coluna texto). `ContentTranslation.updatedBy` já tem FK real para `user` (`ContentTranslationUpdatedByFk`).

---

## 3. Diagrama ER — CMS e configuração (resumo)

Entidades de conteúdo são maioritariamente **independentes** (sem FK entre si). A ligação a traduções é polimórfica (`entityType` + `entityId`).

```mermaid
erDiagram
  Modality ||--o{ TrainingSlot : "modalityId SET NULL"
  SiteSettings
  SiteHome
  ContactSettings
  PageContent
  Post
  Event
  GalleryItem
  FaqItem
  AssociationPost
  Sponsor
  HistoryMilestone
  ModuleFlag
  ContentTranslation
  TranslationCache
  AuditLog

  TrainingSlot {
    text id PK
    enum day
    text startTime
    text endTime
    text modality
    text modalityId FK
    boolean published
  }

  ContentTranslation {
    text id PK
    varchar entityType
    varchar entityId
    varchar field
    varchar locale
    text value
    varchar sourceHash
    varchar updatedBy
  }

  AuditLog {
    text id PK
    varchar actorUserId
    varchar actorRole
    varchar action
    varchar entityType
    varchar entityId
    jsonb metadata
  }

  ModuleFlag {
    text key PK
    boolean enabled
    text updatedBy
  }
```

---

## 4. Análise de normalização

### 4.1 Primeira forma normal (1FN)

**Regra:** cada atributo é atómico; não há grupos repetitivos em colunas; cada linha é identificável (PK).

| Exemplo no schema | Avaliação |
| --- | --- |
| `Payment`: um montante, um método, uma data por linha | Cumpre 1FN — vários pagamentos = várias linhas, não “lista” numa célula |
| `MemberModality`: um par membro+modalidade por linha | Cumpre 1FN (relação N:N normalizada) |
| `Person.titles` (`text[]`) | **Fronteira 1FN**: array PostgreSQL com vários títulos numa coluna. Aceitável como tipo de domínio; estritamente, 1FN clássica pediria tabela `PersonTitle(personId, title)` |
| `ContactSettings.openingHours` / `SiteHome.sectionOrder` (`jsonb`) | Documentos embutidos — **fora da 1FN relacional clássica**; intencional para CMS singleton (ver §5) |

### 4.2 Segunda forma normal (2FN)

**Regra:** 1FN + todo atributo não-chave depende da **chave completa** (relevante quando a PK é composta).

Quase todas as entidades usam PK surrogate (`id` CUID/UUID) → 2FN é trivial: não há dependência parcial de parte de uma chave composta.

| Exemplo | Avaliação |
| --- | --- |
| `Charge` com UK `(memberId, planId, period)` mas PK = `id` | Os atributos (`amountCents`, `status`, …) dependem do `id`; a UK é restrição de negócio, não PK composta. **Cumpre 2FN** |
| `MemberModality` UK `(memberId, modalityId)` + PK `id` | Idem |
| `ContentTranslation` UK `(entityType, entityId, field, locale)` + PK `id` | Idem — `value` / `sourceHash` identificam-se pela linha `id` |

### 4.3 Terceira forma normal (3FN)

**Regra:** 2FN + não há dependências transitivas (atributo não-chave não determina outro não-chave de forma que exija entidade separada).

| Exemplo | Avaliação |
| --- | --- |
| `Plan.name`, `Plan.amountCents` só em `Plan`; `Charge` guarda *snapshot* `amountCents` no momento da geração | Bom desenho: o valor cobrado **não** depende só do plano actual (histórico). Ver denormalização intencional |
| `Charge.kind` vs `Plan.kind` | `kind` em `Charge` é redundante com o plano (transitivo via `planId`). **Denormalização intencional** para filtrar sem JOIN (§5) |
| `Payment.memberId` vs `Charge.memberId` | Redundante: o membro já vem da cobrança. **Denormalização intencional** para índices (`Payment_memberId_paidAt_idx`); igualdade **enforced** pela FK composta (ver §6 P2 resolvido) |
| Dados do tutor em `Member` (`guardianName`, `guardianPhone`, `guardianEmail`) | Se o “tutor” fosse entidade reutilizada, haveria dependência `guardianName → guardianPhone`. Aqui é contacto **embutido** na ficha (1:1 fraco). Aceitável em 3FN prática; extrair `Guardian` só se o mesmo tutor servir vários membros |
| `AuditLog.actorRole` | Snapshot do papel no momento da acção — não se actualiza se o `user.role` mudar. Intencional (auditoria) |

**Conclusão geral:** o núcleo Member–Plan–Charge–Payment está em **3FN** com denormalizações pontuais e conscientes. CMS usa JSON/`text[]` de propósito.

---

## 5. Desnormalização intencional

| O quê | Onde | Razão |
| --- | --- | --- |
| `Charge.amountCents` + `kind` | Cópia do plano na geração | Histórico imutável; filtros `kind`/`period` sem JOIN |
| `Payment.memberId` | Também em `Charge` | Consultas e índice por membro+data; listagens rápidas. **Integridade:** FK composta `Payment(chargeId, memberId) → Charge(id, memberId)` (migração `PaymentChargeMemberFk`) |
| `TrainingSlot.modality` (texto) + `modalityId` (FK) | Texto depreciado a curto prazo (i18n / free-text); **canónico = `modalityId`** | API resolve o nome via `modalityRef`; escrita sincroniza texto; órfãos free-text sem FK (ex. “Sparring / Técnica”) |
| `AuditLog.actorRole` + `metadata` jsonb | Sem FK rígida à entidade alvo | Auditoria append-only; sobrevive a deletes/renames |
| `ReminderLog.recipientEmail` | Cópia do email no envio | Histórico do destinatário mesmo se `Member.email` mudar |
| `SiteHome` / `SiteSettings` / `ContactSettings` jsonb | Singleton CMS | Evita dezenas de tabelas para config pouco relacional |
| `ContentTranslation` polimórfica | Sem FK TypeORM | Um mecanismo para Post, FAQ, Person, etc. |

---

## 6. Problemas / riscos de normalização

Relatório original do desenho *as-is*, com o estado **depois** das correções de integridade (P3 → P2 → P1).

### P1 — `TrainingSlot.modality` vs `modalityId` — **resolvido (canónico = FK)**

- **Problema (histórico):** dois sítios de verdade para o nome da modalidade; podiam divergir.
- **Correcção:** `modalityId` é canónico; `ScheduleService` resolve o nome via relação na leitura; escrita já sincronizava texto a partir do catálogo; migração `TrainingSlotModalityCanonical` faz backfill + alinha texto e **reporta** slots free-text sem match (não aborta). Coluna texto mantida a curto prazo (i18n / seed / admin free-text); drop a médio prazo.

### P2 — `Payment.memberId` vs `Charge.memberId` — **resolvido (FK composta)**

- **Problema (histórico):** a aplicação gravava ambos a partir da cobrança, mas a BD não impedia divergência.
- **Correcção:** API deriva `memberId` da charge (rejeita mismatch no DTO); migração `PaymentChargeMemberFk` com pre-check (abort se houver ids maus) + `UNIQUE (id, memberId)` em `Charge` + FK `Payment(chargeId, memberId) → Charge(id, memberId)`. Trade-off: mantém denormalização para índices e garante igualdade na BD (declarativo vs trigger).
- **Efeito colateral:** alterar `Charge.memberId` numa cobrança que já tem pagamentos passa a falhar na BD (nenhum código faz isto hoje).

### P3 — `Charge.kind` vs `Plan.kind` — **aberto (aceite)**

- **Problema:** snapshot `Charge.kind` pode dessincronizar se o plano mudar (improvável) ou se apontarem mal o `planId`.
- **Sugestão / estado:** a cópia na geração de cobranças mantém-se intencional (histórico). Não se força `charge.kind = plan.kind` na BD.
- **Nota (aparte):** `PaymentsService.list` valida o filtro `kind` **antes** de construir a query — é *input validation* fail-fast do parâmetro do cliente, **não** uma correcção de drift `Charge.kind` ↔ `Plan.kind`.

### P4 — Arrays e JSON vs 1FN (CMS) — **aberto (aceite)**

- **Problema:** `Person.titles`, `openingHours`, `navigationLinks`, `sectionOrder` não são relações 1FN clássicas.
- **Sugestão:** manter enquanto o CMS for singleton/documento; extrair tabelas só se precisarem de queries relacionais (ex. “todos os títulos do clube”).

### P5 — FKs lógicas sem TypeORM (`ModuleFlag.updatedBy`, `Payment.recordedByUserId`) — **aberto**

- **Problema:** estas colunas referenciam `user` sem FK na BD / sem relação TypeORM.
- **Nota:** `ContentTranslation.updatedBy` já tem FK real (`ContentTranslationUpdatedByFk`) — fora deste ponto.
- **Sugestão:** adicionar FK opcional `ON DELETE SET NULL` quando estabilizar o modelo de users — **a confirmar** com Better Auth (ids estáveis).

P1 e P2 eram os riscos mais relevantes para um relatório de engenharia e estão fechados no código; P3–P5 ficam como trade-offs conscientes (P3 aceite).

---

## 7. Inventário rápido de entidades

| Grupo | Entidades |
| --- | --- |
| Auth | `user`, `session`, `account`, `passkey`, `verification` |
| Membros / billing | `Member`, `Plan`, `Charge`, `Payment`, `MemberModality`, `Enrollment`, `ReminderLog`, `AuditLog` |
| Catálogo / site | `Modality`, `TrainingSlot`, `Person`, `Post`, `Event`, `GalleryItem`, `FaqItem`, `AssociationPost`, `Sponsor`, `HistoryMilestone` |
| Config CMS | `SiteHome`, `SiteSettings`, `ContactSettings`, `PageContent`, `ModuleFlag` |
| i18n | `ContentTranslation`, `TranslationCache` |

Fonte de registo: `packages/database/src/entities/index.ts` (`entities` array).

---

## 8. Referências

| Tema | Caminho |
| --- | --- |
| Enums / flags | `packages/database/src/enums.ts` |
| Migrações | `packages/database/src/migrations/` |
| Casos de uso que usam este modelo | [`requirements.md`](./requirements.md), [`activity-diagrams.md`](./activity-diagrams.md) |
