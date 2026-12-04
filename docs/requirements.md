# Requisitos de software — VH Team Fighters

Documento de engenharia derivado do código actual do monorepo (`packages/database`, `apps/api`, `apps/web`).  
Não inventa funcionalidades: o que não existe no código está marcado como *a implementar* ou *fora de âmbito*.

---

## 1. Atores

| Ator | Tipo | Acesso ao sistema | Descrição |
| --- | --- | --- | --- |
| **Visitante** | Primário | Site público (sem login) | Qualquer pessoa que consulta o site, submete inscrição ou usa o chat público (se o módulo estiver ligado). |
| **Editor** | Primário | Backoffice `/admin` | Utilizador com `UserRole.EDITOR`. Gere conteúdo CMS (home, páginas, notícias, etc.). **Sem** acesso a billing, sócios/atletas, inscritos operacionais nem audit financeiro. |
| **Admin** | Primário | Backoffice `/admin` | Utilizador com `UserRole.ADMIN`. Tudo o que o Editor faz, mais operações de clube: inscritos, membros, planos, cobranças, pagamentos, lembretes, audit, security. |
| **Super Admin** | Primário | Backoffice `/admin` | Utilizador com `UserRole.SUPER_ADMIN`. Inclui Admin + gestão de *feature flags* (`/admin/modulos`) e de utilizadores (`/admin/utilizadores`, RF-30). No código, bypassa restrições `@Roles`. |
| **Sócio / Atleta** | Secundário (negócio) | **Sem acesso ao sistema** | Entidade `Member` (`isMember` e/ou `isAthlete`). Não tem login nem portal. O **Admin** actua em seu nome (ficha, planos, cobranças, pagamentos). |
| **Utilizador autenticado sem permissões** | Secundário | Sessão Better Auth | `UserRole.NONE`. Único endpoint de aplicação relevante: `GET /api/me`. Sem acesso ao backoffice. |

**Nota sobre “staff”:** não existe papel `STAFF` no código. Quem trabalha no dia-a-dia usa o papel **Editor** ou **Admin**.

---

## 2. Requisitos funcionais

Cada RF mapeia capacidades observadas na API e/ou na web. Módulos opcionais dependem de `ModuleFlag`.

### 2.1 Site público (Visitante)

| ID | Requisito | Evidência |
| --- | --- | --- |
| **RF-01** | O visitante consulta a homepage com secções configuráveis (hero, clube, modalidades, horários, pessoas, etc.). | `GET /api/public/home`, `apps/web` `/` |
| **RF-02** | O visitante consulta o *bundle* de conteúdo do site (definições, páginas estáticas, modalidades publicadas e FAQ **quando** o módulo `faq` está ligado), via `site-content` — **não** há rotas públicas dedicadas só para FAQ ou modalidades. | `GET /api/public/site-content` |
| **RF-03** | O visitante consulta horários, contactos e pessoas (lutadores/treinadores). | `/api/public/schedule`, `/contact`, `/people` |
| **RF-04** | O visitante consulta notícias, eventos, galeria, história, associação e patrocinadores **apenas se** o respectivo módulo estiver activo; caso contrário a página responde 404. | Flags `news`, `events`, `gallery`, `history`, `association`, `sponsors` |
| **RF-05** | O visitante consulta planos de treino públicos (informativos; sem checkout online). | `GET /api/public/plans` (apenas `TRAINING` públicos/activos) |
| **RF-06** | O visitante submete um pedido de inscrição com consentimento de privacidade, sujeita a rate limit e honeypot. | `POST /api/public/enrollments` (flag `enrollments`) |
| **RF-07** | O visitante usa o chat público com IA, se o módulo `public_chat` estiver ligado. | `POST /api/public/chat` |
| **RF-08** | O visitante consulta o mapa de módulos activos. | `GET /api/public/modules` |
| **RF-09** | O visitante pode pedir conteúdo localizado (`?lang=` ≠ `pt`) nas rotas públicas configuradas. | `PublicLocaleInterceptor` + i18n na web |
| **RF-10** | O visitante consulta a política de privacidade. | Página `/privacidade` (CMS ou fallback partilhado) |

### 2.2 Autenticação e sessão

| ID | Requisito | Evidência |
| --- | --- | --- |
| **RF-11** | Utilizadores do backoffice autenticam-se com email/password e/ou passkey. O registo público está desactivado. | Better Auth `/api/auth/*`, `disableSignUp: true` |
| **RF-12** | Um utilizador autenticado consulta a própria sessão. | `GET /api/me` |
| **RF-13** | Utilizadores Editor/Admin/Super Admin alteram a password; se `mustChangePassword`, o resto do backoffice fica bloqueado até alterarem. | `POST /api/admin/me/change-password` |
| **RF-14** | Admins gerem passkeys da conta (security). | `/admin/security` |

### 2.3 Backoffice — conteúdo (Editor+)

| ID | Requisito | Evidência |
| --- | --- | --- |
| **RF-15** | O Editor gere homepage, definições do site, páginas por chave, contactos, modalidades, horários e pessoas. | Controllers `/api/admin/home`, `site-settings`, `pages`, `contact`, `modalities`, `schedule`, `people` |
| **RF-16** | O Editor gere eventos, notícias, galeria, FAQ, associação, história e patrocinadores conforme flags. Cada entidade com listagem admin expõe também leitura por id (`GET /api/admin/<entidade>/:id`, 404 se ausente), com os mesmos guards da listagem. | Módulos correspondentes |
| **RF-17** | O Editor obtém URLs pré-assinadas para upload de media (S3). | `POST /api/admin/media/presign` |
| **RF-18** | O Editor gere traduções de conteúdo (manual e/ou DeepL) e pré-visualiza traduções. | `/api/admin/translations`, `/api/admin/translate` |
| **RF-19** | O Editor consulta o assistente admin (IA), se `admin_assistant` estiver ligado; o âmbito de ferramentas financeiras/membros é mais restrito para EDITOR. | `POST /api/admin/assistant/query` |

### 2.4 Backoffice — operação e billing (Admin+)

| ID | Requisito | Evidência |
| --- | --- | --- |
| **RF-20** | O Admin lista, consulta, cria, edita (campos de contacto; `message` serve de notas) e elimina inscrições, actualiza o estado, reenvia email e exporta/apaga dados (RGPD). A eliminação definitiva é recusada (409) se a inscrição já foi convertida em atleta/sócio — nesse caso usa-se a eliminação RGPD. Criar/editar/eliminar são auditados (`ENROLLMENT_CREATED/UPDATED/DELETED`). | `/api/admin/enrollments*` |
| **RF-21** | O Admin converte uma inscrição num **atleta** (`Member` com `isAthlete: true`), opcionalmente também sócio (`isMember`), actuando em nome do Sócio/Atleta. | `POST .../enrollments/:id/convert-to-athlete` |
| **RF-22** | O Admin gere fichas de atletas e sócios (CRUD, filtros por estado de pagamento no período, histórico, exportação). | `/api/admin/members*` |
| **RF-23** | O Admin gere planos `TRAINING` e `MEMBERSHIP` (ciclo, valor, vencimento). | `/api/admin/plans` |
| **RF-24** | O Admin **gera manualmente** cobranças por período para membros `ACTIVE` (operação idempotente) e pode criar uma **cobrança avulsa** (sócio, valor, vencimento, plano opcional — por omissão o plano actual do sócio; descrição opcional guardada só na auditoria). A avulsa nasce `PENDING` com `period` sintético (`OO` + 8 hex) e é auditada (`CHARGE_CREATED`). | `POST /api/admin/charges/generate`, `POST /api/admin/charges/one-off` |
| **RF-25** | O Admin lista, resume e exporta cobranças (CSV/PDF); pode perdoar (`waive`) uma cobrança sem pagamentos; **edita** o vencimento (sempre) e o valor (só sem pagamentos e não `PAID`, senão 409) e **elimina** uma cobrança só se não tiver pagamentos nem estiver `PAID` (senão 409 «Usa «Dispensar» em vez de eliminar»). Auditado (`CHARGE_UPDATED`, `CHARGE_DELETED`). | `/api/admin/charges*`, `PATCH`/`DELETE /api/admin/charges/:id` |
| **RF-26** | O Admin regista pagamentos contra uma cobrança (métodos manuais: numerário, MB Way, transferência, cartão, outro), pode **editar** um pagamento (data, método, valor — o estado da cobrança é recalculado na mesma transacção e o total pago não pode exceder o valor da cobrança) e pode anular um pagamento. Auditado (`PAYMENT_UPDATED`); o recibo é enfileirado só depois do commit. | `POST .../charges/:id/payments`, `PATCH`/`DELETE /api/admin/payments/:id` |
| **RF-27** | O Admin **dispara manualmente** a campanha de lembretes de cobrança (antes do vencimento / em atraso), se `email_reminders` estiver ligado. | `POST /api/admin/reminders/run` |
| **RF-28** | O Admin consulta o registo de auditoria. | `GET /api/admin/audit-logs` |
| **RF-29** | O Super Admin liga ou desliga módulos (*feature flags*). | `GET /api/admin/modules`, `PATCH /api/admin/modules/:key` |
| **RF-30** | O Super Admin gere utilizadores do backoffice: lista (pesquisa/paginação), cria (password temporária enviada por email, ou mostrada uma vez se o SMTP falhar), altera nome/papel/estado, repõe password e elimina. Não pode eliminar, despromover ou desactivar a própria conta, nem o último Super Admin activo. Utilizadores com registos associados (auditoria, traduções, pagamentos, módulos) são desactivados e anonimizados em vez de apagados. | `GET/POST /api/admin/users`, `GET/PATCH/DELETE /api/admin/users/:id`, `POST /api/admin/users/:id/reset-password`, UI `/admin/utilizadores` |

### 2.5 Fora de âmbito actual (não implementar neste documento)

- Portal de login para Sócio/Atleta.
- Gateway de pagamento online (Stripe, Multibanco automático, etc.).
- Papel `STAFF` distinto de Editor/Admin.
- Agendamento automático de geração de cobranças e lembretes (*ver RNF-11*).

---

## 3. Requisitos não funcionais

| ID | Categoria | Requisito |
| --- | --- | --- |
| **RNF-01** | Segurança | Helmet, validação de DTOs, limites de *body*, sessões Better Auth, papéis (`SUPER_ADMIN` / `ADMIN` / `EDITOR` / `NONE`), `AdminGuard` + `RolesGuard`. |
| **RNF-02** | Segurança | Rate limiting (Redis) em login, inscrições e chat; honeypot no formulário de inscrição. |
| **RNF-03** | Segurança | Passkeys (WebAuthn) e obrigatoriedade de mudança de password no primeiro acesso (`mustChangePassword`). |
| **RNF-04** | Segurança | Uploads apenas via URL pré-assinada, com tipos MIME e pastas permitidos; API interna não exposta publicamente em produção. |
| **RNF-05** | Desempenho | Cache de respostas públicas relevantes (ex. home); Redis para filas e rate limit; invalidação/revalidação do site após alterações de conteúdo. |
| **RNF-06** | Disponibilidade / monitorização | Endpoints `GET /api/health` (Postgres + Redis; S3 opcional) e `GET /api/ready` (inclui S3 obrigatório) para *liveness*/*readiness* — **não** são casos de uso de negócio. |
| **RNF-07** | Disponibilidade | Filas BullMQ para emails de inscrição e lembretes; falhas de envio reflectidas em estados (`EnrollmentStatus.FAILED`, `ReminderSendStatus.FAILED`). |
| **RNF-08** | Privacidade / RGPD | Consentimento explícito na inscrição (`privacyConsent` / `consentAt`); página de privacidade; exportação e eliminação de dados de inscrição no backoffice (`gdpr-export`, `gdpr-erase`). |
| **RNF-09** | Privacidade / RGPD | Campos sensíveis da ficha de membro (morada, CC, etc.) restritos ao Admin; assistente/API pública não os expõem. |
| **RNF-10** | Auditoria | Acções relevantes de billing e operação registadas em `AuditLog` (actor, papel, entidade, metadata). |
| **RNF-11** | Evolução | **Agendamento automático** da geração de cobranças e dos lembretes de email (*cron* / job agendado) — **a implementar**; no estado actual estas operações são apenas manuais (RF-24, RF-27). |
| **RNF-12** | Modularidade | Funcionalidades opcionais controladas por `ModuleFlag`; módulo desligado → 404 no público / 403 no admin (conforme `ModuleFlagGuard`). |

---

## 4. Diagrama de casos de uso (estilo flowchart)

O GitHub não renderiza UML *use case* nativo; usa-se um *flowchart* Mermaid com actores à esquerda e casos de uso ao centro.

```mermaid
flowchart LR
  subgraph Atores
    V[Visitante]
    E[Editor]
    AD[Admin]
    SA[Super Admin]
    M[Sócio / Atleta<br/>sem acesso ao sistema]
    N[Utilizador NONE]
  end

  subgraph Público
    UC01[Consultar site e conteúdo]
    UC02[Consultar planos públicos]
    UC03[Submeter inscrição]
    UC04[Usar chat público]
  end

  subgraph Auth
    UC10[Autenticar no backoffice]
    UC11[Alterar password / passkeys]
    UC12[Consultar sessão /api/me]
  end

  subgraph CMS["CMS Editor+"]
    UC20[Gerir conteúdo do site]
    UC21[Upload media]
    UC22[Gerir traduções]
    UC23[Usar assistente admin]
  end

  subgraph Ops["Operação Admin+"]
    UC30[Gerir inscritos e RGPD]
    UC31[Converter inscrição em atleta]
    UC32[Gerir atletas e sócios]
    UC33[Gerir planos]
    UC34[Gerar cobranças]
    UC35[Registar / anular pagamentos]
    UC36[Disparar lembretes]
    UC37[Consultar auditoria]
  end

  subgraph Plataforma
    UC40[Gerir feature flags]
  end

  V --> UC01
  V --> UC02
  V --> UC03
  V --> UC04

  N --> UC12

  E --> UC10
  E --> UC11
  E --> UC20
  E --> UC21
  E --> UC22
  E --> UC23

  AD --> UC10
  AD --> UC11
  AD --> UC20
  AD --> UC21
  AD --> UC22
  AD --> UC23
  AD --> UC30
  AD --> UC31
  AD --> UC32
  AD --> UC33
  AD --> UC34
  AD --> UC35
  AD --> UC36
  AD --> UC37

  SA --> UC10
  SA --> UC40
  SA -.->|inclui capacidades Admin| AD

  UC31 -.->|Admin actua em nome de| M
  UC32 -.->|Admin actua em nome de| M
  UC34 -.->|cobranças do| M
  UC35 -.->|pagamentos do| M

  UC31 -.->|«include»| UC30
  UC35 -.->|«include»| UC34
```

**Legenda de relações (conceito SE):**

- Linha sólida: associação actor → caso de uso.
- `«include»`: o caso base inclui sempre o outro (ex.: converter inscrição implica gerir o fluxo de inscritos).
- Tracejado para Sócio/Atleta: participação **passiva** (sem login); o Admin executa.

---

## 5. Casos de uso detalhados

Escolhidos os três fluxos com maior impacto de negócio e lógica: inscrição pública, conversão em membro, e registo de pagamento.

### 5.1 UC-01 — Submeter pedido de inscrição

| Campo | Conteúdo |
| --- | --- |
| **ID** | UC-01 |
| **Nome** | Submeter pedido de inscrição |
| **Actor primário** | Visitante |
| **RF relacionados** | RF-06, RF-10, RNF-02, RNF-08 |
| **Pré-condições** | Módulo `enrollments` activo; formulário visível em `/contactos` (ou CTA de inscrição). |
| **Pós-condições (sucesso)** | Existe um `Enrollment` com estado `NEW` ou `SENT`; consentimento e `consentAt` gravados; email de notificação enfileirado (BullMQ). |

**Fluxo principal**

1. O Visitante abre `/contactos` e preenche nome, email, telefone e mensagem.
2. Aceita o consentimento de privacidade (ligação a `/privacidade`).
3. Submete o formulário (`POST /api/public/enrollments`).
4. A API valida o DTO, rejeita honeypot preenchido e aplica rate limit por IP.
5. Persiste a inscrição e enfileira o email para `ENROLLMENT_NOTIFY_TO`.
6. O Visitante vê confirmação de sucesso na UI.

**Fluxos alternativos / erro**

| ID | Condição | Comportamento |
| --- | --- | --- |
| A1 | Módulo `enrollments` desligado | UI “inscrições fechadas”; API responde 404 via `ModuleFlagGuard`. |
| A2 | Rate limit excedido | Pedido rejeitado; Visitante deve tentar mais tarde. |
| A3 | Honeypot / validação falhada | Pedido rejeitado sem criar inscrição útil. |
| A4 | Falha no envio de email (worker) | Inscrição pode ficar / passar a `FAILED`; Admin pode `retry` (RF-20). |

---

### 5.2 UC-02 — Converter inscrição em atleta (opcionalmente também sócio)

| Campo | Conteúdo |
| --- | --- |
| **ID** | UC-02 |
| **Nome** | Converter inscrição em atleta (opcionalmente também sócio) |
| **Actor primário** | Admin |
| **Actors secundários** | Sócio / Atleta (**sem acesso ao sistema** — criado como `Member`) |
| **RF relacionados** | RF-20, RF-21, RF-22 |
| **Pré-condições** | Admin autenticado; inscrição existente; módulo `payments` activo (atleta); se também for sócio, `membership` activo. |
| **Pós-condições (sucesso)** | Existe um `Member` com `isAthlete: true` (e `isMember` se pedido) ligado à inscrição; inscrição marcada `HANDLED`; evento de auditoria `ENROLLMENT_CONVERTED` (quando aplicável no serviço). |

**Fluxo principal**

1. O Admin autentica-se no backoffice e abre `/admin/enrollments`.
2. Selecciona uma inscrição e inicia a conversão.
3. Confirma dados da ficha; opcionalmente marca também como sócio e indica planos.
4. A API cria o `Member` (`isAthlete: true`, `isMember` opcional) e associa `enrollmentId`.
5. Actualiza o estado da inscrição para `HANDLED`.
6. O Admin passa a gerir a ficha em `/admin/atletas` e/ou `/admin/socios` **em nome do** Sócio/Atleta.

**Fluxos alternativos / erro**

| ID | Condição | Comportamento |
| --- | --- | --- |
| A1 | Sem sessão / papel insuficiente | 401/403; Editor não acede a este fluxo. |
| A2 | Módulo `payments`/`membership` desligado | Operação / ecrã indisponível conforme guards e filtros de navegação. |
| A3 | Inscrição já convertida ou inválida | API rejeita; sem segundo `Member` duplicado pela mesma inscrição (unicidade `enrollmentId`). |
| A4 | Dados obrigatórios em falta | Validação do DTO; conversão não concluída. |

---

### 5.3 UC-03 — Registar pagamento de uma cobrança

| Campo | Conteúdo |
| --- | --- |
| **ID** | UC-03 |
| **Nome** | Registar pagamento de uma cobrança |
| **Actor primário** | Admin |
| **Actors secundários** | Sócio / Atleta (**sem acesso**; o pagamento é registado na sua cobrança) |
| **RF relacionados** | RF-24, RF-25, RF-26, RF-27, RNF-10, RNF-11 |
| **Pré-condições** | Admin autenticado; billing activo (`payments` e/ou `membership`); existe `Charge` em estado que permita pagamento (ex. `PENDING` / `PARTIAL`); valor e método válidos. |
| **Pós-condições (sucesso)** | Existe um `Payment` associado à cobrança; `Charge.status` actualizado (`PARTIAL` ou `PAID`); auditoria `PAYMENT_RECORDED`; opcionalmente recibo enfileirado se `email_reminders` estiver ligado. |

**Fluxo principal**

1. O Admin gera cobranças do período **manualmente** (`POST /api/admin/charges/generate`), se ainda não existirem (RF-24).
2. Em `/admin/pagamentos` (ou ficha do membro), selecciona a cobrança do Sócio/Atleta.
3. Regista montante, método (`CASH` \| `MBWAY` \| `TRANSFER` \| `CARD` \| `OTHER`), data e referência/notas.
4. A API cria o `Payment`, recalcula o estado da `Charge` e escreve `AuditLog`.
5. Se os lembretes por email estiverem activos, pode enfileirar recibo.
6. O Admin confirma na lista que a cobrança ficou `PARTIAL` ou `PAID`.

**Fluxos alternativos / erro**

| ID | Condição | Comportamento |
| --- | --- | --- |
| A1 | Cobrança inexistente ou já `WAIVED` / `PAID` de forma incompatível | API rejeita o registo. |
| A2 | Admin anula o pagamento (`DELETE /api/admin/payments/:id`) | Pagamento removido; estado da cobrança recalculado. |
| A3 | Admin prefere perdoar em vez de cobrar | `PATCH .../waive` **sem** pagamentos existentes (fluxo paralelo a UC-03). |
| A4 | Lembretes / recibo falham no worker | `ReminderLog` com `FAILED`; cobrança e pagamento já persistidos. |
| A5 | Geração automática de cobranças | **Não existe** — ver RNF-11 (*a implementar*). |

---

## 6. Rastreabilidade rápida (RF → UC)

| Caso de uso | Requisitos |
| --- | --- |
| UC-01 Submeter inscrição | RF-06, RF-10 |
| UC-02 Converter inscrição | RF-20, RF-21, RF-22 |
| UC-03 Registar pagamento | RF-24, RF-25, RF-26, RF-27 |

Os restantes RF cobrem consulta de conteúdo, CMS, flags e autenticação, representados no diagrama da secção 4.

---

## 7. Referências no repositório

| Área | Caminho |
| --- | --- |
| Papéis e flags | `packages/database/src/enums.ts` |
| Entidades | `packages/database/src/entities/` |
| Guards / roles | `apps/api/src/auth/` |
| Inscrições | `apps/api/src/enrollments/` |
| Membros / cobranças / pagamentos | `apps/api/src/members/`, `charges/`, `payments/` |
| Navegação admin e módulos | `apps/web/src/lib/admin-nav.ts`, `modules.ts` |
| Site público | `apps/web/src/app/(site)/` |
