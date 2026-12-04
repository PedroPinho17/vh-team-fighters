# Guia de aprendizagem — engenharia de software no VH Team Fighters

Este ficheiro resume **o que aprendeste em cada fase**, liga cada conceito ao **código e docs do repo**, e termina com perguntas de auto-avaliação.

Documentos irmãos: [requirements](./requirements.md) · [activity-diagrams](./activity-diagrams.md) · [database](./database.md) · [testing](./testing.md).

---

## Fase 1 — Análise do sistema existente

| Conceito | Explicação curta | Onde ver no repo |
| --- | --- | --- |
| **Ator** | Papel que interage com o sistema (humano ou externo). Distingue quem *usa* o software de quem é só dado de negócio. | `packages/database/src/enums.ts` (`UserRole`); `apps/web/src/lib/roles.ts`, `admin-nav.ts` |
| **Actor primário vs secundário** | Primário inicia casos de uso (Visitante, Admin). Secundário participa sem controlar o fluxo (Sócio/Atleta **sem login**; Utilizador `NONE`). | [requirements.md §1](./requirements.md) |
| **Caso de uso (descoberta)** | Capacidade observável no código (endpoint + ecrã), não desejo de produto inventado. | Controllers em `apps/api/src/*/`, rotas `apps/web/src/app/(site)/` e `admin/` |
| **Feature flag / módulo** | Funcionalidade ligável sem deploy de código novo (`ModuleFlag`). | `MODULE_FLAG_KEYS` em `enums.ts`; `apps/api/src/modules/` |

**Ideia-chave:** analisar o *as-is* evita documentar features que não existem (ex.: portal do sócio, cron de cobranças).

---

## Fase 2 — Requisitos e casos de uso

| Conceito | Explicação curta | Onde ver no repo |
| --- | --- | --- |
| **Requisito funcional (RF)** | O que o sistema *faz* para um actor (comportamento). | [requirements.md §2](./requirements.md) (RF-01…) |
| **Requisito não funcional (RNF)** | Como o sistema se comporta: segurança, desempenho, disponibilidade, RGPD. Health/ready entram aqui, **não** como casos de uso. | [requirements.md §3](./requirements.md); `apps/api/src/health/` |
| **Diagrama de casos de uso** | Visão de quem faz o quê. No GitHub usamos Mermaid *flowchart* (não há UML nativo). | [requirements.md §4](./requirements.md) |
| **«include»** | O caso A **inclui sempre** o B (ex.: converter inscrição implica fluxo de inscritos). | Diagrama §4; UC-02 |
| **«extend»** (conceito) | Comportamento opcional que estende um caso base em certas condições. No nosso diagrama usámos ramos manuais (waive vs pagar) mais do que «extend» formal. | Comparar UC-03 fluxos A3 (waive) em requirements |
| **Pré / pós-condições** | Estado obrigatório antes e depois do caso de uso. | UC-01…UC-03 em [requirements.md §5](./requirements.md) |
| **Fluxo principal vs alternativo** | Caminho feliz vs erros e variantes (429, 409, módulo off). | Mesmos UC; código em `enrollments.service.ts`, `members.service.ts`, `charges.service.ts` |

---

## Fase 3 — Diagramas de atividades

| Conceito | Explicação curta | Onde ver no repo |
| --- | --- | --- |
| **Diagrama de atividades** | Sequência de acções, decisões e caminhos de erro (mais “algoritmo” que o diagrama de casos de uso). | [activity-diagrams.md](./activity-diagrams.md) |
| **Nó de decisão (losango)** | Ponto com pelo menos dois ramos (*Sim/Não*, estados da cobrança, etc.). | Diagramas §1–§3 |
| **Partição / swimlane (ideia)** | Separar responsabilidades (Visitante vs Admin vs worker de email). No Mermaid agrupámos por fluxo sequencial com comentários de actor. | Diagrama inscrição + `EnrollmentEmailProcessor` |
| **Caminho de erro sem rollback total** | Ex.: pagamento já *commitado*, falha só no enqueue do recibo. | `ChargesService.enqueueReceipt`; activity-diagrams §2 |

**Ideia-chave:** o diagrama de atividades explica *como* corre o RF/UC; o de casos de uso explica *quem* e *para quê*.

---

## Fase 4 — Modelo de dados e normalização

| Conceito | Explicação curta | Onde ver no repo |
| --- | --- | --- |
| **ER / cardinalidade** | Entidades, chaves e 1:N / N:N / 0..1. | [database.md](./database.md) §1–3; `packages/database/src/entities/` |
| **1FN** | Atributos atómicos; sem listas “escondidas” numa célula (com nuances para `jsonb` / arrays). | `Payment` (várias linhas) vs `Person.titles` (`text[]`) |
| **2FN** | Sem dependência parcial da chave composta. Com PK surrogate (`id`), 2FN é quase automática. | `Charge` (PK `id` + UK de negócio) |
| **3FN** | Sem dependências transitivas indevidas entre não-chaves. | `Plan` guarda preço; `Charge.amountCents` é *snapshot* histórico |
| **Desnormalização intencional** | Redundância de propósito (performance, histórico, auditoria). | `Payment.memberId` (com FK composta), `Charge.kind`, `TrainingSlot.modality` texto + `modalityId` |
| **Integridade referencial** | FK / `ON DELETE` (e FK compostas) protegem o modelo. | `Charge` → Member `RESTRICT`; `Payment(chargeId, memberId)` → `Charge`; `TrainingSlot.modalityId` → `Modality` `SET NULL` |
| **Canónico vs legado** | Um campo é a fonte de verdade; o outro existe por compatibilidade. | `TrainingSlot.modalityId` canónico; texto resolvido na API (`ScheduleService.present`) |

**Ideia-chave:** “normalizado” ≠ “sem redundância nenhuma”; [database.md §6](./database.md) mostra P1–P2 resolvidos e P4–P5 ainda abertos.

---

## Fase 5 — Testes e cobertura

| Conceito | Explicação curta | Onde ver no repo |
| --- | --- | --- |
| **Teste unitário** | Testa uma unidade (serviço) isolada. | `*.service.spec.ts` |
| **Mock** | Substituto controlado de uma dependência (repo, Redis, fila). | `apps/api/src/testing/query-builder.mock.ts`; specs de payments/charges |
| **Integração / smoke** | Vários componentes ou stack real (Compose). | `*.http.spec.ts`; CI `compose-smoke` |
| **Cobertura de linhas** | % de linhas de código executadas pelos testes. | `pnpm --filter @vh/api test:cov` → tabela + `coverage/` |
| **Cobertura de ramos (branches)** | % de lados de decisões (`if`, `&&`, …) exercitados. | Mesmo relatório; limiar em `vitest.config.ts` |
| **Limiar (threshold)** | Mínimo aceite; abaixo disso o comando falha (CI vermelho). | `apps/api/vitest.config.ts`; job CI `test:cov` |
| **Vitest ≈ Jest** | Mesma família de ideias (`describe`/`it`/`vi.fn`, coverage). Este monorepo usa Vitest. | [testing.md](./testing.md) |

**Ideia-chave:** cobertura alta no caminho feliz não garante bons ramos — por isso medimos *branches* também.

---

## Mapa rápido: conceito → ficheiro

```text
Ator / papéis          → packages/database/src/enums.ts (UserRole)
RF / UC                → docs/requirements.md
Atividades             → docs/activity-diagrams.md
ER / 1–3FN             → docs/database.md + packages/database/src/entities/
Testes + cobertura     → docs/testing.md + apps/api/vitest.config.ts
Inscrição              → apps/api/src/enrollments/
Membros / conversão    → apps/api/src/members/members.service.ts
Cobranças / pagamentos → apps/api/src/charges/, payments/
```

---

## Auto-avaliação (5 perguntas)

Tenta responder sem abrir os docs; depois expande a solução.

### 1. Qual é a diferença entre o actor **Admin** e o actor **Sócio/Atleta** neste projecto?

<details>
<summary>Resposta</summary>

O **Admin** é actor primário com login no backoffice (`UserRole.ADMIN`): gere fichas, cobranças e pagamentos. O **Sócio/Atleta** é actor secundário de negócio (`Member`): **não tem acesso ao sistema**; o Admin actua em seu nome. Não confundir `Member` com `user`.
</details>

### 2. O que significa a relação **«include»** entre “Converter inscrição” e “Gerir inscritos”?

<details>
<summary>Resposta</summary>

A conversão **pressupõe** o fluxo de gestão de inscritos (a inscrição tem de existir e ser tratada no contexto admin). O caso de conversão não faz sentido isolado sem esse contexto — daí «include», não um atalho opcional («extend»).
</details>

### 3. Porque é que `Charge.amountCents` não viola a ideia de 3FN neste domínio?

<details>
<summary>Resposta</summary>

Porque o valor cobrado é um **snapshot histórico**: se o `Plan.amountCents` mudar depois, as cobranças antigas devem manter o valor original. Não é redundância “preguiçosa”; é requisito de negócio. Ver database.md §4–5.
</details>

### 4. Num diagrama de atividades do pagamento, porque é que a falha ao enfileirar o recibo **não** desfaz o `Payment`?

<details>
<summary>Resposta</summary>

O pagamento e a auditoria já foram *commitados* na transacção. O recibo é um efeito colateral best-effort (`enqueueReceipt` captura o erro e faz `WARN`). Falhar o HTTP depois do commit obrigaria o admin a “pagar duas vezes” ao repetir — ver `charges.service.ts` e activity-diagrams §2.
</details>

### 5. Qual a diferença entre cobertura de **linhas** e de **ramos**, e porque é que o CI usa limiares?

<details>
<summary>Resposta</summary>

**Linhas:** percentagem de linhas executadas. **Ramos:** percentagem de decisões tomadas nos dois (ou mais) sentidos. Podes cobrir muitas linhas só com o caminho feliz e deixar `else`/erros por testar. Os limiares em `vitest.config.ts` (via `test:cov`) fazem o CI falhar se a cobertura global descer abaixo do piso anti-regressão.
</details>

---

## Próximos passos sugeridos (estudo)

1. Desenhar à mão o UC “Disparar lembretes” a partir de `reminders.service.ts`.
2. Propor (só em papel) uma tabela `PersonTitle` e discutir se vale a pena vs `text[]`.
3. Correr `pnpm --filter @vh/api test:cov`, abrir `apps/api/coverage/index.html` e inspeccionar um ficheiro com ramos vermelhos.
4. Ler P1–P2 em [database.md](./database.md) §6 e comparar a FK composta real em `PaymentChargeMemberFk` com uma alternativa por *trigger* — qual preferes e porquê?
5. Explicar porque a migração de modalidades **reporta** órfãos e a de pagamentos **aborta** se houver mismatches.
