# Modelo de dados

Fonte de verdade: entidades TypeORM em [`entities/index.ts`](../../packages/database/src/entities/index.ts) e migrações listadas em [`migrations.spec.ts`](../../packages/database/src/migrations/migrations.spec.ts) (ficheiros `176*.ts` na mesma pasta). Tipos e *enums* em [`enums.ts`](../../packages/database/src/enums.ts). A maior parte das entidades herda `BaseIdEntity` (`id` texto CUID2) de [`base-id.ts`](../../packages/database/src/entities/base-id.ts) — classe abstrata, não registada no DataSource.

Convenção Mermaid: `||--o{` um-para-muitos; `}o--||` muitos-para-um.

---

## 1. Diagrama ER — autenticação

Entidades: **User**, **Session**, **Account**, **Verification**, **Passkey**, **TwoFactor**.

```mermaid
erDiagram
  User ||--o{ Session : userId
  User ||--o{ Account : userId
  User ||--o{ Passkey : userId
  User ||--o| TwoFactor : userId
  User {
    text id PK
    text email UK
    enum role
    boolean active
    boolean mustChangePassword
    boolean twoFactorEnabled
  }
  Session {
    text id PK
    text token UK
    text userId FK
    text authMethod
  }
  TwoFactor {
    text id PK
    text userId FK
    text secret
    text backupCodes
  }
  Account {
    text id PK
    text accountId
    text providerId
    text userId FK
  }
  Passkey {
    text id PK
    text userId FK
    text credentialID
  }
  Verification {
    text id PK
    text identifier
    text value
  }
```

## 2. Diagrama ER — CMS e site

Entidades: **SiteHome**, **SiteSettings**, **PageContent**, **NavItem**, **ContactSettings**, **Person**, **PersonMilestone**, **PersonCredential**, **TrainingSlot**, **ScheduleException**, **Modality**, **Event**, **Post**, **GalleryItem**, **GalleryAlbum**, **FaqItem**, **AssociationPost**, **AssociationMenuCategory**, **AssociationMenuItem**, **Sponsor**, **HistoryMilestone**, **ModuleFlag**.

```mermaid
erDiagram
  Modality }o--o| PriceGroup : priceGroupId
  TrainingSlot }o--o| Modality : primaryModalityId
  TrainingSlot ||--o{ TrainingSlotModality : slotId
  TrainingSlotModality }o--|| Modality : modalityId
  Person }o--o| Modality : modalityId
  Person ||--o{ PersonModality : personId
  PersonModality }o--|| Modality : modalityId
  GalleryItem }o--o| GalleryAlbum : albumId
  AssociationMenuItem }o--|| AssociationMenuCategory : categoryId
  Person ||--o{ PersonMilestone : personId
  Person ||--o{ PersonCredential : personId
  NavItem }o--o| NavItem : parentId
  SiteHome {
    text id PK
    enum heroImageMode
    text heroTitle
  }
  SiteSettings {
    text id PK
    text clubName
  }
  PageContent {
    text id PK
    text key UK
  }
  NavItem {
    text id PK
    text key UK
    text parentId
  }
  ContactSettings {
    text id PK
  }
  Person {
    text id PK
    enum role
  }
  TrainingSlot {
    text id PK
    text modality
    text modalityId FK
  }
  Modality {
    text id PK
    text slug UK
    text priceGroupId FK
    text category
  }
  Event {
    text id PK
  }
  Post {
    text id PK
    text slug UK
  }
  GalleryItem {
    text id PK
    text albumId FK
    text videoKey
  }
  GalleryAlbum {
    text id PK
    text slug UK
    text coverItemId FK
    text category
  }
  FaqItem {
    text id PK
  }
  AssociationPost {
    text id PK
    enum category
  }
  AssociationMenuCategory {
    text id PK
    varchar slug UK
  }
  AssociationMenuItem {
    text id PK
    text categoryId FK
    int priceCents
  }
  Sponsor {
    text id PK
    enum tier
  }
  HistoryMilestone {
    text id PK
    int year
  }
  ModuleFlag {
    text key PK
    boolean enabled
  }
  PriceGroup {
    text id PK
    text name UK
  }
```

## 3. Diagrama ER — membros e faturação

Entidades: **Enrollment**, **Member**, **MemberModality**, **Plan**, **PriceGroup**, **BillingSettings**, **Charge**, **Payment**, **AuditLog**, **ReminderLog**.

```mermaid
erDiagram
  User |o--o{ Charge : overriddenByUserId
  User |o--o{ ContentTranslation : updatedBy
  Enrollment |o--o| Member : enrollmentId
  Plan |o--o{ Member : trainingPlanId
  Plan |o--o{ Member : membershipPlanId
  Person |o--o{ Member : personId
  Member ||--o{ MemberModality : memberId
  Modality ||--o{ MemberModality : modalityId
  Modality }o--o| PriceGroup : priceGroupId
  Member ||--o{ Charge : memberId
  Plan |o--o{ Charge : planId
  Charge ||--o{ Payment : chargeId
  Member ||--o{ Payment : memberId
  Charge ||--o{ ReminderLog : chargeId
  Payment |o--o{ ReminderLog : paymentId
  BillingSettings {
    text id PK
    int registrationFeeCents
  }
  Member {
    text id PK
    varchar memberNumber UK
    enum status
  }
  MemberModality {
    uuid id PK
    text memberId FK
    text modalityId FK
  }
  Charge {
    text id PK
    enum kind
    varchar period
    int amountCents
    varchar prorationRatio
    enum waiverReason
  }
  Payment {
    text id PK
    text chargeId FK
    text memberId FK
    int amountCents
  }
  Plan {
    text id PK
    enum kind
    int amountCents
  }
  Enrollment {
    text id PK
    enum status
  }
  AuditLog {
    text id PK
    text action
  }
  ReminderLog {
    text id PK
    enum type
  }
```

`Payment.recordedByUserId` e `AuditLog.actorUserId` são colunas de auditoria **sem** FK a `User` (apenas texto).

## 4. Diagrama ER — traduções

Entidades: **ContentTranslation**, **TranslationCache**.

```mermaid
erDiagram
  ContentTranslation {
    text id PK
    varchar entityType
    varchar entityId
    varchar field
    varchar locale
    varchar source
  }
  TranslationCache {
    uuid id PK
    varchar sourceHash
    varchar targetLang
  }
```

---

## 5. Catálogo de entidades (colunas e restrições)

Resumo por classe exportada em [`entities/index.ts`](../../packages/database/src/entities/index.ts). Detalhe fino: ficheiro da entidade + migração que a criou/alterou.

### User (`user`)

| Coluna | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| id | text PK | não | BaseIdEntity |
| name, email | text | não | email único |
| emailVerified | boolean | não | default false |
| image | text | sim | |
| role | UserRole | não | SUPER_ADMIN, ADMIN, PRESIDENT, EDITOR, NONE (máx. um PRESIDENT) |
| mustChangePassword | boolean | não | |
| active | boolean | não | default true (migração UserActive) |
| twoFactorEnabled | boolean | não | default false; segundo fator (TOTP) confirmado (migração TwoFactor) |
| createdAt, updatedAt | timestamp(3) | não | |

### Session (`session`)

token único; FK `userId` → User CASCADE. `authMethod` TEXT NULL, CHECK `password`\|`second-factor`\|`passkey`: como a sessão foi aberta (gravado pela API ao criar a sessão; uma sessão renovada herda o da anterior). Sessões antigas ficam NULL e contam como só palavra-passe.

### Account (`account`)

Better Auth; `accountId`, `providerId`, tokens; FK User CASCADE. Migração CredentialAccountIdIsUserId alinha `accountId` a `userId` para credential.

### Verification (`verification`)

Tokens Better Auth (`identifier`, `value`, `expiresAt`).

### Passkey (`passkey`)

WebAuthn; índice `userId`; FK User CASCADE.

### TwoFactor (`twoFactor`)

Plugin `twoFactor` do Better Auth (TOTP + códigos de recuperação). Uma linha por utilizador (índice único `userId`, FK User CASCADE). `secret` e `backupCodes` gravados cifrados pelo Better Auth (com `BETTER_AUTH_SECRET`); `verified` (false até o primeiro código ser aceite); `failedVerificationCount` / `lockedUntil` (bloqueio após tentativas falhadas). A entidade nunca seleciona `secret` nem `backupCodes`.

### SiteHome (`SiteHome`)

Conteúdo da homepage: hero*, CTA, `heroImageKey`, `heroImagePosition`, **`heroImageMode`** (BACKGROUND|FEATURE), `clubIntro`, `clubHeading` / `clubLinkLabel`, cartões «O clube» (`clubPillar1Icon`/`Title`/`Text` … `clubPillar3*`, ícones na allowlist partilhada; títulos/textos traduzíveis), `sectionOrder` / `sectionVisibility` jsonb. Marca: `logoKey`, `faviconKey` e `loginImageKey` (imagem da página de entrada do backoffice; nula = `heroImageKey`).

### SiteSettings (`SiteSettings`)

`clubName`, `headerBrandLine1` / `headerBrandLine2` (nome em duas linhas junto ao emblema; só Super Administrador altera), SEO, `navigationLinks` jsonb (legado), campos associação/história. `associationLogoKey` TEXT opcional (chave `branding/…` no object storage) — logótipo da associação no hero e no pin do mapa de `/associacao`. `associationLatitude` / `associationLongitude` NUMERIC(10,7) opcionais (WGS84) marcam o pin do mapa «Onde estamos» em `/associacao`; preenchem-se no painel, à mão ou pelo botão que consulta o Nominatim através de `POST /api/admin/geocode` (só administração, com limite de pedidos). Sem coordenadas, a página mostra só o cartão da morada; nunca usa as coordenadas do ginásio (`ContactSettings`). `fightersWorldTitlesCount` INTEGER NULL (0–999, CHECK) e `fightersWorldTitlesLabel` TEXT NULL (máx. 40 na API; traduzível) — KPI «títulos mundiais» no cabeçalho de `/lutadores` (editável em Definições › Lutadores); contagem nula esconde o segundo indicador; rótulo vazio usa o fallback da UI_COPY. `historyFounderPersonId` TEXT NULL FK → `Person` SET NULL (fundador/treinador principal em História; preferido face a `historyFounderName`, que fica só como texto legado). Secção «Quem lidera o clube» em `/historia` (editada em `/admin/historia`): `leadershipEnabled` BOOLEAN default false (desligada = secção escondida), `leadershipTitle` / `leadershipIntro` TEXT NULL (vazios usam a UI_COPY; traduzíveis), `presidentName` TEXT NULL (máx. 80; nunca traduzido; sem nome não há cartão do presidente), `presidentRoleLabel` TEXT NULL (máx. 80; traduzível), `presidentQuote` TEXT NULL (máx. 280; traduzível), `presidentPhotoKey` TEXT NULL (chave `people/…`, bucket público), `leadershipShowFounder` BOOLEAN default true (o cartão usa o treinador de `historyFounderPersonId`) e `founderBlurb` TEXT NULL (máx. 200; traduzível). Limites dinâmicos (NOT NULL com predefinições iguais aos hardcodes antigos): `associationBarDaysBefore` (0–60), `scheduleNoticeDaysAhead` (1–60), `homeNewsCount` / `homeEventsCount` / `homeFeaturedMax` (1–12), `footerSponsorsMax` (0–24); `enrollmentNotifyEmail` TEXT NULL (só Super Administrador lê e altera, como o «Email de envio»; nunca no payload público); `appShortName` TEXT NULL (máx. 12, PWA).

### PageContent (`PageContent`)

`key` único; título, markdown, SEO.

### CustomPage (`CustomPage`)

Páginas CMS personalizadas montadas por blocos. PK `id` UUID; `slug` VARCHAR(120) único (`CustomPage_slug_key`); `status` VARCHAR(20) `DRAFT`\|`PUBLISHED` (CHECK + default `DRAFT`); `publishedAt` TIMESTAMPTZ opcional; `title` VARCHAR(160); `intro` texto opcional; `seoTitle` / `seoDescription` opcionais; `blocks` JSONB (default `[]`, CHECK array — heading / text / image / callout; tipos novos sem migração); `createdAt` / `updatedAt` TIMESTAMPTZ. Índice (`status`,`updatedAt`).

### GraduationRank (`GraduationRank`)

Nível/cinto de uma modalidade. PK `id` UUID; `modalityId` FK → Modality CASCADE; `name` VARCHAR(80); `colorHex` VARCHAR(7) (default `#F8FAFC`); `sortOrder` int; `createdAt` / `updatedAt`. Índice (`modalityId`,`sortOrder`).

### MemberGraduation (`MemberGraduation`)

Graduação actual de um atleta numa modalidade. UK (`memberId`,`modalityId`); `currentRankId` FK → GraduationRank SET NULL (null = «Sem graduação»); `promotedAt` DATE; `showOnPublicPage` bool (default false); `notes` texto opcional.

### GraduationSession (`GraduationSession`)

Convocatória de exame. `modalityId` FK → Modality RESTRICT; `title`; `examDate` DATE; `examTime` / `location` opcionais; `priceCents` ≥ 0; `status` DRAFT\|NOTIFIED\|COMPLETED; `notificationId` FK → Notification SET NULL; `notifiedAt` / `completedAt`.

### GraduationSessionCandidate (`GraduationSessionCandidate`)

Atleta convocado. UK (`sessionId`,`memberId`); `startingRankId` / `targetRankId` / `awardedRankId` FK → GraduationRank SET NULL; `outcome` PENDING\|PASSED\|FAILED\|ABSENT; `notes`; `decidedAt`.

### NavItem (`NavItem`)

Menu CMS; `key` único; `parentId` auto-FK (migração); `href`, `label`, `sortOrder`, `visible`.

### ContactSettings (`ContactSettings`)

Morada, mapa, redes, `openingHours` jsonb.

### Person (`Person`)

`PersonRole` FIGHTER|COACH; `titles` text[]; foto; publicado; `publicationConsent` («Autorização para publicação», RGPD — obrigatória para o perfil ser público), com `publicationConsentAt` (obrigatório quando há autorização, CHECK), `publicationConsentBy` e `publicationConsentRole` (`SELF` | `GUARDIAN`; nulos nos perfis anteriores à migração PublicationConsent); `featuredOnHome` («Mostrar na página inicial», sem limite: todos os marcados aparecem no carrossel da página inicial, pela `sortOrder`; sem nenhum marcado, mostra os primeiros publicados, tantos quantos `SiteSettings.homeFeaturedMax`); `modalityId` FK opcional → Modality = **modalidade principal** (SET NULL se a modalidade desaparecer). Carreira (todos anuláveis): `cvPdfKey` (PDF em `cvs/…`, só via confirmCv), `yearsExperience`, `rank`, `foundedYear`, `championsSinceYear`.

### PersonModality (`PersonModality`)

N:N Person–Modality (UK `personId`+`modalityId`); FK Person CASCADE; FK Modality RESTRICT. A principal em `Person.modalityId` tem de ser uma das linhas desta tabela quando existem modalidades.

### PersonMilestone (`PersonMilestone`)

Marcos de carreira do perfil (Person); `year`, `title`, `detail` opcional, `highlight` (default false), `sortOrder`; FK `personId` → Person CASCADE. Índices em `personId` e `sortOrder`. A ordem manual (`sortOrder` ASC) manda no backoffice e no site público; ano (mais recente primeiro) e data de criação só desempatam. Um marco novo sem ordem entra pelo ano (acima do primeiro mais antigo) e empurra os seguintes uma posição.

### PersonCredential (`PersonCredential`)

Credenciais / certificações do perfil (Person); `title`, `issuer` opcional, `year` opcional, `sortOrder`; FK `personId` → Person CASCADE. Índices em `personId` e `sortOrder`.

### TrainingSlot (`TrainingSlot`)

`WeekDay`; `startTime`/`endTime` texto; **`modality` texto** (rótulo livre ou nomes unidos); **`modalityId`** FK opcional → Modality = primeira modalidade do catálogo (SET NULL). Várias modalidades via `TrainingSlotModality`.

### TrainingSlotModality (`TrainingSlotModality`)

N:N TrainingSlot–Modality (UK `slotId`+`modalityId`); FK Slot CASCADE; FK Modality RESTRICT. Sem linhas = horário só com texto livre.

### ScheduleException (`ScheduleException`)

Excepção pontual ao horário semanal recorrente (feriado, encerramento, horário especial). `startDate`/`endDate` (`DATE`, inclusive, CHECK `endDate >= startDate`); `kind` (`ScheduleExceptionKind`: `CLOSED` \| `SPECIAL_HOURS`); `title` VARCHAR(200); `note` texto opcional; `specialStartTime`/`specialEndTime` (`HH:MM`, opcionais, tipicamente para `SPECIAL_HOURS`); `published` (default true). Índices por `startDate` e (`published`,`startDate`,`endDate`). Sem FK para `TrainingSlot` — sobrepõe o ecrã público por data.

### Modality (`Modality`)

`slug` único; `priceGroupId` → PriceGroup; publicado; `featuredOnHome` («Mostrar na página inicial», no máximo 3, pela `order`); `category` opcional, da lista fixa `MODALITY_CATEGORIES` (`MARTIAL_ARTS`, `FITNESS`, `OTHER`), usada pelo assistente do site para agrupar as modalidades que cita (nula = «Outras»).

### Event, Post, GalleryItem, FaqItem

CMS clássico; Post.slug único; índices published/order. `GalleryItem.albumId` → GalleryAlbum (opcional, SET NULL ao apagar o álbum). `GalleryItem.videoKey` (opcional): vídeo mp4/webm em `gallery/`; nesse caso `imageKey` é a imagem de capa.

### GalleryAlbum (`GalleryAlbum`)

Álbuns da galeria: `name` (texto traduzível, `gallery_album.name`), `slug` único (chave estável para filtros; não muda ao renomear), `sortOrder`, `coverItemId` (opcional: foto do próprio álbum escolhida como capa no backoffice; FK para `GalleryItem`, SET NULL ao apagar a foto; nula, ou foto que saiu do álbum ou está despublicada, faz o site usar a primeira foto publicada), `category` (opcional: `TRAINING`, `COMPETITION`, `GRADUATION`, `EVENT` ou `OTHER`, com CHECK; lista em `@vh/shared` `GALLERY_ALBUM_CATEGORIES`; aparece no site como etiqueta traduzida por cima do título do álbum). Nomes únicos sem distinguir maiúsculas (validado na API). Apagar um álbum deixa as fotos sem álbum e remove as traduções do álbum.

### AssociationPost (`AssociationPost`)

`AssociationPostCategory`; WhatsApp reserva; ordem.

### AssociationMenuCategory (`AssociationMenuCategory`)

Secções da ementa digital do bar da associação (`/associacao/ementa`, módulo `association_menu`): `name` VARCHAR(80), `subtitle` VARCHAR(160) opcional, `slug` único (âncora estável dos separadores; não muda ao renomear), `compact` (linhas só com texto e preço, para bebidas e sobremesas), `sortOrder`. A API recusa apagar uma categoria que ainda tem pratos.

### AssociationMenuItem (`AssociationMenuItem`)

Pratos da ementa: `categoryId` → AssociationMenuCategory (CASCADE), `name` VARCHAR(140), `description` opcional, `priceCents` INTEGER com CHECK `>= 0`, `imageUrl` opcional (chave `associacao/…`), `available` (falso = «Esgotado»; o prato continua na lista), `featured`, `sortOrder`. Índices em (`categoryId`, `sortOrder`) e em `available`.

### Sponsor (`Sponsor`)

`SponsorTier` OURO|PRATA|BRONZE; `amountCents` opcional.

### HistoryMilestone (`HistoryMilestone`)

`year`, `title`, `body`, `sortOrder`.

### ModuleFlag (`ModuleFlag`)

PK `key`; `enabled`; sem BaseIdEntity.

### Enrollment (`Enrollment`)

Pedido público; `EnrollmentStatus`; `privacyConsent`, `consentAt`, `erasedAt`.

### Member (`Member`)

Ficha; `isAthlete`/`isMember` (check: pelo menos um); `memberNumber` UK; `MemberStatus`; FKs Plan, Enrollment, Person; campos ficha (photoKey, address, citizenCardNumber). Autorização de publicação (RGPD): `publicationConsentAt`, `publicationConsentBy`, `publicationConsentRole` (`SELF` | `GUARDIAN`), todos nulos ou todos preenchidos (CHECK); sem ela as graduações não são públicas. `anonymisedAt`: data da anonimização (RGPD art. 17.º). `leftAt` (DATE, dia de Lisboa): data de saída, gravada quando o estado passa de ativo a suspenso ou saiu (também ao arquivar), mantida enquanto não volta a ativo e limpa ao voltar; é a data de «Saídas por mês» nas Estatísticas. `monthlyFeeCents` (nulo = mensalidade calculada pelas modalidades; preenchido quando a combinação não tem preço). `trainingPlanId` está **obsoleto**: a faturação já não o lê; a coluna é removida numa migração posterior.

### MemberModality (`MemberModality`)

PK uuid; UK (`memberId`,`modalityId`); `startedAt`/`endedAt`; M:N Member–Modality.

### Plan (`Plan`)

`PlanKind`, `BillingCycle`, `amountCents`, `dueDay` 1–28.

### PriceGroup (`PriceGroup`)

`monthlyPriceCents`, `addOnPriceCents`, `amountPendingConfirmation`, `name` UK.

### BillingSettings (`BillingSettings`)

PK default `'default'`; `registrationFeeCents`; `chargeRegistrationOnReactivate` (**obsoleto**: quem regressa nunca paga nova inscrição); `prorateFirstMonth`; `whatsappGroupName` (só para mostrar o nome do grupo do clube no envio de notificações).

### Charge (`Charge`)

UK (`memberId`,`kind`,`period`); `ChargeKind` REGISTRATION|MONTHLY|MEMBERSHIP; `suggestedAmountCents` / `amountCents`; override fields + FK `overriddenByUserId` → `User` SET NULL; `prorationRatio`; `ChargeStatus`; `waiverReason` (`ChargeWaiverReason` LEGACY|OTHER, só quando WAIVED — check) com a nota em `waivedReason`; UK auxiliar (`id`,`memberId`) para FK composta do Payment. O estado da inscrição de um atleta é **derivado** da cobrança REGISTRATION/`INSCRICAO` (Paga, Por pagar, Anterior à app, Isenta, Sem registo); não há tabela nem booleano próprios.

### Payment (`Payment`)

`chargeId` + **`memberId`** (desnormalizado, FK composta); `amountCents` > 0; `PaymentMethod`; `recordedByUserId` (sem FK a `User`).

### AuditLog (`AuditLog`)

Polimórfico (`entityType`, `entityId`); índices por entidade/ação/ator; `actorUserId` sem FK; `actorRole` como *snapshot* do papel no momento do registo.

### ReminderLog (`ReminderLog`)

`ReminderType`, `ReminderSendStatus`; `recipientEmail` snapshot; unique parciais SENT.

### Notification (`Notification`)

Uma ação «Enviar notificação»: `NotificationChannel` (EMAIL, WHATSAPP, EMAIL_AND_WHATSAPP, WHATSAPP_GROUP), `NotificationAudience` + `audienceParams` JSONB (`memberIds`, `modalityIds`, `period`), `templateKey`, `subject`, `bodyTemplate`; FK `createdByUserId` → `user` SET NULL; contagens `emailCount` / `whatsappCount` / `skippedCount` (*snapshot* no momento da criação); índice por `createdAt`.

### NotificationRecipient (`NotificationRecipient`)

Uma pessoa × um canal de uma Notification: FK `notificationId` CASCADE, FK `memberId` → `Member` CASCADE, `NotificationRecipientChannel` (EMAIL, WHATSAPP, PUSH), `NotificationRecipientStatus` (QUEUED, SENT, FAILED, OPENED, MARKED_SENT, SKIPPED), `destination` (*snapshot* do email ou telefone E.164; em PUSH, o email de contacto que corresponde a um utilizador com dispositivo), `renderedSubject` / `renderedBody` (mensagem personalizada), `error`, `sentAt`, `openedAt`. UK (`notificationId`,`memberId`,`channel`); índice (`memberId`,`createdAt`) para o aviso de duplicados nas últimas 24 h.

### SlugRedirect (`SlugRedirect`)

Endereço antigo de uma modalidade ou notícia, guardado quando o slug muda: `oldSlug`, FK `modalityId` → `Modality` CASCADE ou FK `postId` → `Post` CASCADE (CHECK `num_nonnulls(modalityId, postId) = 1`: exatamente um alvo). UK parciais (`oldSlug`) por tipo de alvo. Cada linha aponta para a entidade (não para outro slug), por isso cadeias a → b → c resolvem sempre para o slug atual. `/modalidades/<antigo>` responde 301 e `/noticias/<antigo>` redireciona de forma permanente (308).

### SmtpSettings (`SmtpSettings`)

SMTP de saída editável pelo Super Administrador (Definições › Email de envio). Uma só linha: PK `id` VARCHAR(20) com CHECK `id = 'club'`. `enabled`, `host`, `port` (CHECK 1–65535), `secure`, `username`, palavra-passe em AES-256-GCM (`passwordCiphertext` / `passwordIv` / `passwordAuthTag` — CHECK: os três nulos ou os três preenchidos), `fromName`, `fromAddress`, FK `updatedByUserId` → `user` SET NULL. Sem linha ou configuração incompleta → fallback para `SMTP_*` no ambiente. A chave `SETTINGS_ENCRYPTION_KEY` (32 bytes base64) é obrigatória só ao guardar a palavra-passe.

### EmailLayout (`EmailLayout`)

Aparência comum a todos os emails (página «Emails» › Aparência). Uma só linha: PK `id` VARCHAR(20) com CHECK `id = 'club'`. `logoKey` (nulo = logótipo do site, `SiteHome.logoKey`), `headerImageKey`, `primaryColor` (CHECK `^#[0-9a-f]{6}$`; a API exige contraste mínimo 4,5:1 com texto branco), `footerText`, `instagramUrl` / `facebookUrl` / `websiteUrl` (só https), `whatsappNumber`, `legalNote`, `theme` (`light` \| `dark`, default `light`), `logoPosition` / `footerImagePosition` (`left` \| `center` \| `right`), `logoSize` (`small` \| `medium` \| `large`), `footerImageKey`, `footerImageLinkUrl` (só https), `textAlign` (`left` \| `center`), `signature` (texto; predefinição «Cumprimentos, VH Team Fighters»), FK `updatedByUserId` → `user` SET NULL, `updatedAt`. Sem linha, os valores por omissão vêm do código (tema claro profissional, cor do clube, morada, Instagram e WhatsApp de `SiteSettings`).

### EmailTemplate (`EmailTemplate`)

Email editado. PK `key` (`EmailTemplateKey`); `subject`, `preheader`, `blocks` JSONB (CHECK array; blocos validados: título, parágrafo, imagem, botão, separador, caixa de destaque — nunca HTML), `signature`, `enabled` (CHECK: só os emails de pagamentos podem ficar desligados), FK `updatedByUserId` → `user` SET NULL, `updatedAt`. Os modelos originais vivem no código (`@vh/shared` `EMAIL_TEMPLATE_DEFINITIONS`): a linha só existe depois de editar e «Repor original» apaga-a.

### PushSubscription (`push_subscription`)

Um dispositivo de um utilizador do backoffice com «Notificações no dispositivo» ligadas (Web Push / VAPID): FK `userId` → `user` CASCADE, `endpoint` (UK `push_subscription_endpoint_key`; só serviços de push conhecidos), chaves `p256dh` e `auth`, `userAgent` (para o nome do dispositivo), `createdAt`, `lastUsedAt`; índice por `userId`. No máximo 10 por utilizador (os mais antigos saem). Linhas apagadas quando o serviço de push responde 404/410. Os atletas não entram no backoffice: só recebem «Notificação na app» se o email de contacto for o de um utilizador com dispositivo.

### PublicPushSubscription (`public_push_subscription`)

Um navegador de um visitante do site que pediu notificações (Web Push / VAPID), sem conta nem dados pessoais: `endpoint` (UK `public_push_subscription_endpoint_key`; só serviços de push conhecidos), chaves `p256dh` e `auth`, tópicos `events`, `news` e `association` (booleanos), `locale` (língua das notificações), `createdAt`, `updatedAt`, `lastUsedAt`. Separada de `push_subscription`: o mesmo navegador pode estar nas duas. A linha é apagada quando o visitante desliga todos os tópicos ou quando o serviço de push responde 404/410.

### PublicPushDelivery (`public_push_delivery`)

Um anúncio aos subscritores públicos: `kind` (`event`, `news`, `association`), `contentId` (sem FK: sobrevive ao conteúdo apagado), contagens `sent`, `failed` e `removed`, `createdAt`, `finishedAt`. A UK `kind` + `contentId` garante que cada conteúdo notifica no máximo uma vez, mesmo que seja guardado de novo ou despublicado e republicado.

### ContentTranslation (`ContentTranslation`)

UK (entityType, entityId, field, locale); CHECK `locale` IN (`'en'`,`'es'`,`'fr'`) e `source` IN (`'deepl'`,`'manual'`) (migração `1765600000000-ContentTranslations.ts`); `sourceHash` derivado do texto PT fonte; FK `updatedBy` → `user` SET NULL (`1765700000000-ContentTranslationUpdatedByFk.ts`).

### TranslationCache (`TranslationCache`)

PK uuid; UK (`sourceHash`,`targetLang`); guarda `sourceText` + tradução.

### AssistantSqlScopeView (`AssistantSqlScopeView`)

O que cada assistente pode ler nas consultas em SQL (`consultar_dados`), por âmbito: PK (`scope`, `viewName`); CHECK `scope` IN (`'public'`,`'SUPER_ADMIN'`,`'ADMIN'`,`'PRESIDENT'`,`'EDITOR'`); `enabled` (vista ligada), `columns` `text[]` (colunas ligadas), `updatedByUserId` (sem FK, só referência para o histórico), `updatedAt`. O teto vem do código (vistas das migrações `1769600000000-AssistantSqlViews.ts` e `1769800000000-AssistantSqlPersonalDataViews.ts` + `sql-catalog.ts`): uma linha nunca abre mais do que isso. Linha em falta = vista desligada. Semeada com todas as vistas de cada âmbito e todas as colunas não sensíveis; as vistas de dados pessoais começam sem linha (desligadas). Só o Super Administrador altera (`PUT /api/admin/assistant/access/:scope`), cada alteração fica no `AuditLog` (`ASSISTANT_SQL_ACCESS_UPDATE`, antes/depois). Ver «Vistas do assistente» abaixo e [`10-seguranca.md`](10-seguranca.md) §6.

#### Vistas do assistente (esquemas `assistant_admin` e `assistant_public`)

Não são tabelas: são vistas `security_barrier` sobre as tabelas acima, com nomes de colunas em português e valores em euros (`*_euros`). Os papéis Postgres `vh_assistant_admin`, `vh_assistant_editor` e `vh_assistant_public` (NOLOGIN, sem palavra-passe) só têm `SELECT` nas vistas do seu esquema e nada no esquema `public`. O papel `vh_assistant_admin_pii` (NOLOGIN) lê as mesmas vistas de `assistant_admin` e também as vistas de dados pessoais, que nenhum outro papel lê.

| Esquema | Vistas | Notas |
| --- | --- | --- |
| `assistant_admin` | `atletas`, `atleta_modalidades`, `cobrancas`, `pagamentos`, `planos`, `grupos_preco`, `inscricoes`, `graduacoes`, `graduacoes_atletas`, `exames_graduacao`, `modalidades`, `horarios`, `horario_modalidades`, `excecoes_horario`, `pessoas`, `pessoa_modalidades`, `percursos`, `eventos`, `noticias`, `galeria_albuns`, `galeria_fotos`, `faq`, `patrocinadores`, `patrocinios_valores`, `instrucoes_pagamento`, `utilizadores`, `historia`, `associacao` | Sem colunas sensíveis. `vh_assistant_editor` só lê as vistas de conteúdo do site. |
| `assistant_admin` (dados pessoais) | `atletas_identificacao`, `atletas_contactos`, `atletas_notas`, `cobrancas_notas`, `pagamentos_detalhes`, `inscricoes_contactos`, `graduacoes_atletas_notas`, `exames_graduacao_notas`, `patrocinios_contrapartidas`, `instrucoes_pagamento_texto`, `utilizadores_contactos` | Só as colunas sensíveis (NIF, cartão de cidadão, data de nascimento, contactos, morada, encarregado de educação, notas, referências de pagamento, contrapartidas, email das contas) e a chave para juntar à vista base (`id`; `atleta_id` + `modalidade_id`; `patrocinador_id`). Desligadas por omissão; só `vh_assistant_admin_pii` as lê. |
| `assistant_public` | `modalidades`, `horarios`, `horario_modalidades`, `excecoes_horario`, `planos`, `precos`, `pessoas`, `pessoa_modalidades`, `percursos`, `eventos`, `noticias`, `galeria_albuns`, `galeria_fotos`, `faq`, `historia`, `associacao` | Só linhas publicadas (pessoas: publicadas e com consentimento), sem dados pessoais nem valores pagos. |

Nunca em nenhuma vista: palavras-passe e resumos (`account`), sessões e verificações, chaves de acesso (`passkey`), segundo fator (`twoFactor`), `push_subscription`, `public_push_subscription`, `public_push_delivery`, a palavra-passe cifrada do `SmtpSettings`, `AuditLog`, `ReminderLog`, traduções. Dados de saúde não existem no modelo.

### AssistantDocument (`AssistantDocument`)

PDFs que os assistentes podem consultar («Documentos do assistente», backoffice em `/admin/assistente/documentos`). `id` (cuid), `name` (1–120, o nome que aparece nas fontes), `visibility` (CHECK `'PUBLIC'`/`'INTERNAL'`, índice: Público serve os dois assistentes, Interno só o do backoffice), `storageKey` (único, `assistant-docs/<uuid>.pdf` no *bucket* privado `S3_PRIVATE_BUCKET`, nunca exposto ao browser), `fileName` (nome original, só para mostrar), `sizeBytes` (1 B–10 MB), `pageCount` (1–300), `textPages` (páginas com texto lido; 0 = PDF digitalizado sem texto), `uploadedByUserId` (sem FK, referência para o histórico), `createdAt`, `updatedAt`. Máximo de 100 documentos (validado na API). Criar, alterar, trocar o ficheiro e apagar ficam no `AuditLog` (`ASSISTANT_DOCUMENT_*`).

### AssistantDocumentPage (`AssistantDocumentPage`)

Texto de uma página de um documento: `id`, `documentId` FK → `AssistantDocument` ON DELETE CASCADE, `pageNumber` (≥1, único com `documentId`), `content` (texto extraído, até 20 000 caracteres por página; páginas sem texto não têm linha) e `search` `tsvector` **gerado** (`to_tsvector('portuguese', content)` STORED, índice GIN `AssistantDocumentPage_search_idx`). A pesquisa usa a configuração `portuguese` do Postgres (radicais e palavras comuns), sem `pgvector` nem embeddings; não ignora acentos (sem `unaccent`). Trocar o ficheiro apaga e volta a criar as páginas do documento numa transação.

---

## 6. Relacionamentos importantes

| Relação | Cardinalidade | Implementação | Porquê |
| --- | --- | --- | --- |
| Member–Modality | M:N | **MemberModality** | Um atleta pratica várias modalidades; histórico com `endedAt` |
| Member–Charge | 1:N | `Charge.memberId` | Cada cobrança pertence a um só membro |
| Charge–Payment | 1:N | `Payment.chargeId` | Vários pagamentos parciais por cobrança |
| Member–Payment | 1:N | `Payment.memberId` | Consulta direta; **não** é M:N pagamento↔atletas — um pagamento não cobre vários membros |
| Modality–PriceGroup | N:1 | `Modality.priceGroupId` | Preço partilhado por grupo |
| Member–Plan | N:1 (×2) | trainingPlanId, membershipPlanId | Legado / quota associação |
| AssistantDocument–AssistantDocumentPage | 1:N | `AssistantDocumentPage.documentId` (CASCADE) | Uma linha por página para pesquisar e citar a página certa |

---

## 7. Normalização (1FN → 2FN → 3FN)

### 1FN

Atributos atómicos: valores monetários em **inteiros** (`amountCents`), não strings «35,00»; *enums* PostgreSQL; listagens em tabelas (`MemberModality`) em vez de CSV. Exceção consciente: `titles text[]` em Person; JSON (`sectionOrder`, `openingHours`); e `Charge.prorationRatio` como string composta de auditoria (ex.: `"12/31"` = dias restantes / dias do mês em Lisboa).

### 2FN

A 2FN aplica-se a **cada** chave candidata, não só à PK surrogate `id`:

- **MemberModality** (`memberId`, `modalityId`): UK de negócio; `startedAt` / `endedAt` dependem do par inteiro; nome e preço da modalidade vivem em `Modality` / `PriceGroup`, não nesta linha.
- **Charge** (`memberId`, `kind`, `period`): UK de negócio; `amountCents`, `suggestedAmountCents`, `prorationRatio` e estado descrevem a cobrança identificada por essa trinca — não há atributo que dependa só de `memberId` ou só de `period` dentro da mesma linha.

### 3FN

Preço mensal não está copiado no `Member`: deriva de modalidades ativas → `PriceGroup` ([`pricing.ts`](../../packages/shared/src/pricing.ts)). O texto `TrainingSlot.modality` é dependência transitiva de `modalityId` (nome canónico em `Modality`) — **violação consciente de 3FN** documentada em §8.

**Exemplo concreto:** se o preço Striking muda, atualiza-se `PriceGroup.monthlyPriceCents`; membros ativos herdam o novo valor na próxima geração / recompute — não há coluna `Member.monthlyFeeCents` (evita anomalia de atualização).

---

## 8. Desnormalizações intencionais

| Padrão | Onde | Razão | Risco |
| --- | --- | --- | --- |
| `Member.fullName` / `email` / `phone` | Member | Copiados de `Enrollment` em `convert-to-athlete` ([`members.service.ts`](../../apps/api/src/members/members.service.ts)) | Podem divergir se a inscrição for editada depois |
| `Payment.memberId` | Payment | Índice/consulta por membro; FK composta obriga igualdade com Charge | Duplicação; mitigado por migração PaymentChargeMemberFk |
| `TrainingSlot.modality` texto | TrainingSlot | Legado i18n/display; canónico = `modalityId` | Divergência texto vs catálogo |
| `Charge.prorationRatio` | Charge | *Snapshot* da fração Lisboa para auditoria/recompute | String `"remaining/days"` a interpretar |
| `Charge.suggestedAmountCents` | Charge | Preserva sugestão quando há override | Dois números a manter coerentes |
| `ReminderLog.chargeId` | ReminderLog | Contexto da cobrança; redundante quando `paymentId` está preenchido | Duplicação aceitável para consultas por cobrança |
| `ReminderLog.recipientEmail` | ReminderLog | *Snapshot* no envio | Email desatualizado se membro mudar |
| `NotificationRecipient.destination` / `renderedBody` | NotificationRecipient | *Snapshot* do contacto e da mensagem tal como foram enviados (histórico e fila do WhatsApp) | Contacto desatualizado se o membro mudar |
| `Notification.emailCount` / `whatsappCount` / `skippedCount` | Notification | Totais da lista do histórico sem contar destinatários | Não acompanham mudanças de estado posteriores |
| `AuditLog.actorRole` | AuditLog | *Snapshot* do papel no momento da ação | Papel do utilizador pode mudar depois |
| `AuditLog` polimórfico | AuditLog | Sem FK por entidade | Sem integridade referencial |
| `ContentTranslation.sourceHash` | ContentTranslation | Invalida linhas DeepL quando o PT fonte muda | Recalcular em cada gravação PT |
| `SiteSettings.navigationLinks` | SiteSettings | Legado face a NavItem | Dois modelos de menu |
| `TranslationCache.sourceText` | TranslationCache | Debug / retranslate | Espaço em disco |
| `ContentTranslation.entityType` varchar | ContentTranslation | Evitar migração a cada tipo novo | Typos em strings |

---

## 9. Histórico de migrações

| Ficheiro | Data lógica (timestamp) | O que mudou |
| --- | --- | --- |
| `1764750000000-InitialSchema.ts` | 1764750000000 | Esquema inicial auth + CMS base (User, Session, Account, Verification, Passkey, SiteHome, Person, TrainingSlot, Event, Post, GalleryItem, ContactSettings, Enrollment) |
| `1764800000000-CredentialAccountIdIsUserId.ts` | 1764800000000 | Corrige `account.accountId` para credential = userId |
| `1764900000000-RolesAndModuleFlags.ts` | 1764900000000 | SUPER_ADMIN + ModuleFlag |
| `1765000000000-CmsAssociationSponsors.ts` | 1765000000000 | SiteSettings, PageContent, Modality, FaqItem, AssociationPost, Sponsor |
| `1765100000000-MembersPaymentsCharges.ts` | 1765100000000 | Plan, Member, Charge, Payment, AuditLog, ReminderLog |
| `1765200000000-MemberModalitiesAndFicha.ts` | 1765200000000 | MemberModality, ficha Member, TrainingSlot.modalityId |
| `1765300000000-TranslationCache.ts` | 1765300000000 | TranslationCache |
| `1765400000000-ClubHistory.ts` | 1765400000000 | HistoryMilestone + meta história + flag history |
| `1765500000000-HomeSections.ts` | 1765500000000 | Secções homepage SiteHome |
| `1765600000000-ContentTranslations.ts` | 1765600000000 | ContentTranslation |
| `1765700000000-ContentTranslationUpdatedByFk.ts` | 1765700000000 | FK updatedBy → user |
| `1765800000000-PaymentChargeMemberFk.ts` | 1765800000000 | FK composta Payment ↔ Charge(memberId) |
| `1765900000000-TrainingSlotModalityCanonical.ts` | 1765900000000 | Canonicaliza modalityId / texto |
| `1766000000000-HeroImagePosition.ts` | 1766000000000 | SiteHome.heroImagePosition |
| `1766100000000-UserActive.ts` | 1766100000000 | user.active |
| `1766200000000-NavItem.ts` | 1766200000000 | NavItem + seed IA |
| `1766300000000-NavItemManualLabels.ts` | 1766300000000 | Traduções manuais labels nav |
| `1766400000000-SmartBilling.ts` | 1766400000000 | PriceGroup, BillingSettings, ChargeKind, smart billing |
| `1766500000000-HeroImageMode.ts` | 1766500000000 | HeroImageMode + SiteHome.heroImageMode |
| `1766600000000-RegistrationWaiverAndMonthlyFee.ts` | 1766600000000 | ChargeWaiverReason + Charge.waiverReason; Member.monthlyFeeCents |
| `1766700000000-Notifications.ts` | 1766700000000 | Notification + NotificationRecipient (envio de notificações por email e fila do WhatsApp); BillingSettings.whatsappGroupName |
| `1766800000000-SlugRedirects.ts` | 1766800000000 | SlugRedirect (slugs antigos de modalidades e notícias → redirecionamento permanente); só esquema, sem alterar conteúdos |
| `1766900000000-PlansModuleFlag.ts` | 1766900000000 | ModuleFlag `plans` (desligado): planos de treino opcionais; planos e `Member.trainingPlanId` ficam como estão |
| `1767000000000-EmailTemplates.ts` | 1767000000000 | Enum `EmailTemplateKey`, EmailLayout (uma linha) e EmailTemplate (emails editados); sem linhas: os modelos originais ficam no código |
| `1767100000000-PushSubscription.ts` | 1767100000000 | Tabela `push_subscription` (dispositivos com Web Push) e valor `PUSH` em `NotificationRecipientChannel`; o `down` apaga as linhas PUSH e recria o enum sem esse valor |
| `1767200000000-HomeFeaturedModalities.ts` | 1767200000000 | Coluna `Modality.featuredOnHome` (default false); o `down` remove a coluna |
| `1767300000000-HomeFeaturedPeople.ts` | 1767300000000 | Colunas `Person.featuredOnHome`, `Person.publicationConsent` (default false) e `Person.modalityId` FK → Modality; o `down` remove índice, FK e colunas |
| `1767400000000-PersonModalities.ts` | 1767400000000 | Tabela `PersonModality` (N:N Person–Modality, UK do par, CASCADE na pessoa, RESTRICT na modalidade); o `up` copia `Person.modalityId` existente; o `down` repõe a principal vazia a partir do join e remove a tabela |
| `1767500000000-TrainingSlotModalities.ts` | 1767500000000 | Tabela `TrainingSlotModality` (N:N Slot–Modality); o `up` copia `TrainingSlot.modalityId`; o `down` repõe `modalityId` vazio a partir do join e remove a tabela |
| `1767600000000-EmailLayoutAppearance.ts` | 1767600000000 | Colunas de aparência em `EmailLayout` (`theme`, `logoPosition`, `logoSize`, `footerImageKey`, `footerImagePosition`, `footerImageLinkUrl`, `textAlign`, `signature`) com CHECKs e predefinição clara; o `down` remove as colunas |
| `1767700000000-PresidentRole.ts` | 1767700000000 | Valor `PRESIDENT` em `UserRole`; o `down` deixa o valor no enum (Postgres não remove valores de enum com segurança) |
| `1767710000000-PresidentUnique.ts` | 1767710000000 | Índice único parcial `User_role_president_unique` (um presidente); o `down` repõe presidentes como `ADMIN` e remove o índice |
| `1767800000000-ScheduleException.ts` | 1767800000000 | Enum `ScheduleExceptionKind` + tabela `ScheduleException` (feriados / horário especial por intervalo de datas); o `down` remove índices, tabela e enum |
| `1767900000000-CustomPage.ts` | 1767900000000 | Tabela `CustomPage` (páginas por blocos JSONB, slug único, estado DRAFT/PUBLISHED); o `down` remove índice e tabela |
| `1768000000000-Graduations.ts` | 1768000000000 | Tabelas `GraduationRank`, `MemberGraduation`, `GraduationSession`, `GraduationSessionCandidate` (escalas de cintos, graduação actual, convocatórias e resultados); o `down` remove as quatro tabelas |
| `1768100000000-AssociationPostCategoryVarchar.ts` | 1768100000000 | `AssociationPost.category` passa de enum para `VARCHAR(80)` anulável (texto livre); o `down` tenta repor o enum |
| `1768200000000-AthleteWelcomeEmail.ts` | 1768200000000 | Valor `athlete_welcome` em `EmailTemplateKey` e alargamento do CHECK de emails opcionais; o `down` não remove o valor do enum |
| `1768300000000-BillingRules.ts` | 1768300000000 | Colunas de regras em `BillingSettings` (`monthlyDueDay`, `monthlyGenerateDay`, `graceDaysBeforeOverdue`, `daysBeforeDueReminder`, `daysAfterOverdueReminder`, `paymentInstructions`) com CHECKs; o `down` remove as colunas |
| `1768400000000-PaymentReceiptsModuleFlag.ts` | 1768400000000 | Flag `payment_receipts` em `ModuleFlag` (ligada por omissão) para comprovativos PDF não fiscais; o `down` remove só essa linha |
| `1768500000000-HeaderBrandWordmark.ts` | 1768500000000 | `SiteSettings.headerBrandLine1` / `headerBrandLine2` (predefinições «VH TEAM» / «FIGHTERS») |
| `1768600000000-AssociationCoordinates.ts` | 1768600000000 | `SiteSettings.associationLatitude` / `associationLongitude` NUMERIC(10,7) opcionais (pin do mapa da associação); o `down` remove as duas colunas |
| `1768700000000-HomeClubPillars.ts` | 1768700000000 | `SiteHome.clubHeading` / `clubLinkLabel` e `clubPillar{1,2,3}Icon|Title|Text` (TEXT NULL; NULL = UI_COPY); o `down` remove as colunas |
| `1768800000000-PersonCareer.ts` | 1768800000000 | Colunas de carreira em `Person` (`cvPdfKey`, `yearsExperience`, `rank`, `foundedYear`, `championsSinceYear`); tabelas `PersonMilestone` e `PersonCredential` (FK CASCADE); o `down` remove tabelas e colunas |
| `1768900000000-AssociationLogo.ts` | 1768900000000 | `SiteSettings.associationLogoKey` TEXT NULL (logótipo da associação em `branding/`); o `down` remove a coluna |
| `1769000000000-FightersHeaderTitles.ts` | 1769000000000 | `SiteSettings.fightersWorldTitlesCount` INTEGER NULL (0–999) e `fightersWorldTitlesLabel` TEXT NULL (KPI do cabeçalho `/lutadores`); o `down` remove as colunas e o CHECK |
| `1769100000000-SmtpSettings.ts` | 1769100000000 | Tabela singleton `SmtpSettings` (`id='club'`): host/porta/secure/utilizador, palavra-passe AES-GCM (`passwordCiphertext`/`passwordIv`/`passwordAuthTag` todos nulos ou todos preenchidos), remetente; o `down` remove a tabela |
| `1769200000000-HistoryFounderPerson.ts` | 1769200000000 | `SiteSettings.historyFounderPersonId` TEXT NULL FK → `Person` SET NULL + índice; backfill a partir de `historyFounderName` (só se houver exatamente um COACH com nome equivalente); o `down` remove FK, índice e coluna |
| `1769300000000-DynamicSiteLimits.ts` | 1769300000000 | Limites dinâmicos em `SiteSettings`: `associationBarDaysBefore` (0–60, def. 7), `enrollmentNotifyEmail` TEXT NULL (só Super Administrador), `scheduleNoticeDaysAhead` (1–60, def. 14), `homeNewsCount` / `homeEventsCount` / `homeFeaturedMax` (1–12, def. 3), `footerSponsorsMax` (0–24, def. 8), `appShortName` TEXT NULL (máx. 12); o `down` remove CHECKs e colunas |
| `1769400000000-GalleryAlbums.ts` | 1769400000000 | Tabela `GalleryAlbum` (`slug` único, `sortOrder`) e `GalleryItem.albumId` TEXT NULL FK SET NULL + índice; backfill a partir do texto `GalleryItem.album` (variantes de maiúsculas/espaços juntas, nome mais usado, slug com -2/-3 em colisões, ordem A–Z) e remoção da coluna `album`; o `down` repõe `album` a partir do álbum e remove FK, índice, coluna, traduções e tabela |
| `1769500000000-PersonMilestoneOrder.ts` | 1769500000000 | Renumera `PersonMilestone.sortOrder` de 0 a n-1 por pessoa, seguindo a ordem que já se via (ano mais recente primeiro, depois `sortOrder`, depois criação), para a ordem manual passar a mandar sem mexer no que aparece; o `down` não faz nada (a ordem anterior não é recuperável) |
| `1769600000000-AssistantSqlViews.ts` | 1769600000000 | Consultas do assistente em SQL: papéis NOLOGIN `vh_assistant_admin` / `vh_assistant_editor` / `vh_assistant_public` (idempotentes, partilhados no cluster), esquemas `assistant_admin` e `assistant_public` com vistas `security_barrier` (só leitura, `SELECT` só nas vistas, nada em `public`), tabela `AssistantSqlScopeView` semeada com todas as colunas não sensíveis por âmbito; o `down` remove a tabela, os esquemas e os papéis (mantém-nos se outra base do cluster ainda os usar) |
| `1769700000000-AssistantDocuments.ts` | 1769700000000 | «Documentos do assistente»: tabela `AssistantDocument` (CHECKs de visibilidade, tamanho, páginas e nome; `storageKey` único; índice por visibilidade) e `AssistantDocumentPage` (FK CASCADE, único (`documentId`, `pageNumber`), coluna gerada `search tsvector` com `to_tsvector('portuguese', content)` e índice GIN); o `down` remove as duas tabelas (os PDFs no armazenamento ficam e podem ser apagados à mão em `assistant-docs/`) |
| `1769800000000-AssistantSqlPersonalDataViews.ts` | 1769800000000 | Dados pessoais do assistente em vistas próprias: as vistas base de `assistant_admin` perdem as colunas sensíveis, que passam para 11 vistas de dados pessoais (com a chave para juntar); papel NOLOGIN `vh_assistant_admin_pii` (idempotente), o único com `SELECT` nelas; as colunas sensíveis já ligadas em `AssistantSqlScopeView` passam para as linhas das vistas novas (mesmo âmbito e estado). O `down` devolve as colunas ligadas às vistas base, repõe as vistas da `1769600000000`, retira as permissões do papel e remove-o (mantém-no se outra base do cluster ainda o usar) |
| `1769900000000-TwoFactor.ts` | 1769900000000 | Segundo fator: `user.twoFactorEnabled` BOOLEAN NOT NULL DEFAULT false; `session.authMethod` TEXT NULL com CHECK (`password`, `second-factor`, `passkey`); tabela `twoFactor` (FK `userId` CASCADE, índice único `userId`). O `down` remove a tabela e as duas colunas |
| `1770000000000-PublicationConsent.ts` | 1770000000000 | Autorização de publicação com data e autor: `Member.publicationConsentAt` TIMESTAMP(3), `publicationConsentBy` VARCHAR(200), `publicationConsentRole` VARCHAR(20) (CHECK `SELF`/`GUARDIAN`; CHECK todos nulos ou todos preenchidos), `Member.anonymisedAt` TIMESTAMP(3); as mesmas três colunas em `Person`, com `publicationConsentAt` = `updatedAt` nos perfis que já tinham autorização e CHECK (sem autorização ⇒ tudo nulo; com autorização ⇒ data preenchida). Atletas existentes começam sem autorização. O `down` remove restrições e colunas |
| `1770100000000-MemberLeftAt.ts` | 1770100000000 | Data de saída: `Member.leftAt` DATE e índice `Member_isAthlete_leftAt_idx`. Preenchida nas fichas suspensas ou que saíram com a última mudança de ativo para suspenso/saiu registada na auditoria (dia de Lisboa); sem registo, usa o dia de Lisboa de `updatedAt`. Fichas ativas ficam a nulo. O `down` remove índice e coluna |
| `1770200000000-TwoFactorEmailCode.ts` | 1770200000000 | Valor `two_factor_code` em `EmailTemplateKey` (email «Código de acesso por email» do segundo fator; obrigatório, por isso o CHECK de emails opcionais não muda); corre fora de transação; o `down` não remove o valor do enum |
| `1770300000000-PublicPush.ts` | 1770300000000 | Notificações públicas (Web Push para visitantes): tabelas `public_push_subscription` (UK `endpoint`, tópicos `events`/`news`/`association`, `locale`) e `public_push_delivery` (UK `kind` + `contentId`: cada conteúdo é anunciado no máximo uma vez). Só cria tabelas; o `down` remove-as |
| `1770400000000-GalleryVideo.ts` | 1770400000000 | Vídeos na galeria: coluna `GalleryItem.videoKey` TEXT NULL (mp4/webm em `gallery/`; `imageKey` passa a ser a capa). Só acrescenta a coluna; o `down` remove-a |
| `1770500000000-LoginImage.ts` | 1770500000000 | Imagem da página de entrada do backoffice: coluna `SiteHome.loginImageKey` TEXT NULL (pasta `branding/`; nula = imagem do topo da página inicial). Só acrescenta a coluna; o `down` remove-a |
| `1770600000000-GalleryAlbumCover.ts` | 1770600000000 | Capa do álbum escolhida no backoffice: coluna `GalleryAlbum.coverItemId` TEXT NULL com FK para `GalleryItem` (ON DELETE SET NULL); nula = a primeira foto é a capa, como antes. Só acrescenta a coluna e a FK; o `down` remove-as |
| `1770700000000-GalleryAlbumCategory.ts` | 1770700000000 | Categoria do álbum: coluna `GalleryAlbum.category` TEXT NULL com CHECK (`TRAINING`, `COMPETITION`, `GRADUATION`, `EVENT`, `OTHER`); nula = sem etiqueta. Só acrescenta a coluna e o CHECK; o `down` remove-os |
| `1770800000000-ModalityCategory.ts` | 1770800000000 | Categoria da modalidade: coluna `Modality.category` TEXT NULL com CHECK (`MARTIAL_ARTS`, `FITNESS`, `OTHER`); nula = sem categoria. Só acrescenta a coluna e o CHECK; o `down` remove-os |
| `1770900000000-HistoryLeadership.ts` | 1770900000000 | «Quem lidera o clube» em `/historia`: colunas novas em `SiteSettings` (`leadershipEnabled` default false, `leadershipShowFounder` default true; `leadershipTitle`, `leadershipIntro`, `presidentName`, `presidentRoleLabel`, `presidentQuote`, `presidentPhotoKey`, `founderBlurb` TEXT NULL). Só acrescenta colunas; o `down` remove-as |
| `1771000000000-AssociationMenu.ts` | 1771000000000 | Ementa digital da associação: tabelas `AssociationMenuCategory` (`slug` único, `compact`, `sortOrder`) e `AssociationMenuItem` (FK CASCADE para a categoria, `priceCents` com CHECK `>= 0`, índices em (`categoryId`, `sortOrder`) e `available`) e a linha `association_menu` desligada em `ModuleFlag`. Só acrescenta; o `down` remove a linha do módulo e as duas tabelas |
| `1771100000000-BillingReminderSendTime.ts` | 1771100000000 | Coluna `reminderSendTime` VARCHAR(5) em `BillingSettings` (hora de envio automático dos emails de pagamento, HH:MM em Europe/Lisbon, predefinição `09:00`). Só acrescenta; o `down` remove a coluna |

---

## 10. Enums PostgreSQL / TypeScript

UserRole, PersonRole, WeekDay, ScheduleExceptionKind, EnrollmentStatus, AssociationPostCategory, SponsorTier, HeroImageMode, PlanKind, ChargeKind, BillingCycle, MemberStatus, PublicationConsentRole, ChargeStatus, PaymentMethod, ReminderType, ReminderSendStatus, NotificationChannel, NotificationAudience, NotificationRecipientChannel, NotificationRecipientStatus, EmailTemplateKey — valores em [`enums.ts`](../../packages/database/src/enums.ts). Constante `REGISTRATION_PERIOD = "INSCRICAO"`.
