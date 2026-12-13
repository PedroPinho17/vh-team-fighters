# Casos de uso

Atores alinhados a [01-visao-e-ambito.md](01-visao-e-ambito.md) e a `UserRole` em [`enums.ts`](../../packages/database/src/enums.ts).

## 1. Diagrama geral (áreas)

```mermaid
flowchart LR
  subgraph Atores
    V[Visitante]
    E[Editor]
    AD[Admin]
    SA[Super Admin]
    M[Atleta/Sócio sem login]
  end

  subgraph Publico
    UC_P1[Consultar site]
    UC_P2[Pedido de inscrição]
    UC_P3[Chat público]
  end

  subgraph Auth
    UC_A1[Autenticar]
    UC_A2[Repor palavra-passe]
    UC_A3[Gerir perfil e chaves de acesso]
  end

  subgraph CMS
    UC_C1[Editar conteúdo e traduções]
    UC_C2[Carregamento media]
  end

  subgraph Clube
    UC_M1[Inscrever atleta]
    UC_M2[Modalidades do atleta]
    UC_M3[Reativar atleta]
  end

  subgraph Billing
    UC_B1[Cobrança automática diária]
    UC_B2[Registar pagamento]
    UC_B3[Ajustar cobrança]
  end

  subgraph Plataforma
    UC_U1[Gerir utilizadores e papéis]
    UC_U2[Gerir módulos]
  end

  V --> UC_P1
  V --> UC_P2
  V --> UC_P3
  E --> UC_A1
  E --> UC_C1
  E --> UC_C2
  AD --> UC_A1
  AD --> UC_M1
  AD --> UC_M2
  AD --> UC_M3
  AD --> UC_B2
  AD --> UC_B3
  SA --> UC_U1
  SA --> UC_U2
  UC_B1 -.->|sistema| AD
  UC_M1 -.->|atua em nome de| M
```

## 2. Casos de uso detalhados

### UC-01 — Pedido de inscrição pelo site

| Campo | Conteúdo |
| --- | --- |
| Ator | Visitante |
| Pré-condições | Módulo `enrollments` ativo; formulário com consentimento |
| Fluxo principal | 1. Preenche nome, email, telefone/mensagem e consentimento. 2. `POST /api/public/enrollments`. 3. Rate limit por IP. 4. Cria `Enrollment` NEW. 5. Enfileira email à equipa. |
| Alternativos | Rate limit excedido → erro; honeypot → rejeição silenciosa/segura; módulo desligado → 404 |
| Pós-condições | Pedido persistido; notificação enfileirada (pode falhar → estado FAILED) |
| Código | [`enrollments.controller.ts`](../../apps/api/src/enrollments/enrollments.controller.ts) |

### UC-02 — Inscrever atleta (criar / converter)

| Campo | Conteúdo |
| --- | --- |
| Ator | Admin |
| Pré-condições | Sessão Admin/Super Admin; módulo `payments`/`membership` conforme operação |
| Fluxo principal | 1. Cria `Member` ou converte `Enrollment` (copia `fullName`, `email`, `phone` da inscrição). 2. Define `isAthlete` / `isMember`, planos e modalidades. 3. Faturação: `ensureAthleteOnCreate` gera REGISTRATION (`INSCRICAO`) + mensalidade do mês Lisboa se aplicável. |
| Alternativos | Validação DTO; email/NIF inválidos; conversão se já convertida |
| Pós-condições | Atleta ACTIVE; cobranças iniciais criadas com `orIgnore` |
| Código | [`members.controller.ts`](../../apps/api/src/members/members.controller.ts), [`billing-automation.service.ts`](../../apps/api/src/billing/billing-automation.service.ts) |

### UC-03 — Adicionar / remover modalidade

| Campo | Conteúdo |
| --- | --- |
| Ator | Admin |
| Pré-condições | Atleta existente |
| Fluxo principal | 1. PATCH membro com lista de modalidades. 2. Cria/atualiza `MemberModality` (`endedAt` ao remover). 3. Pode recalcular mensalidade do mês corrente se regras de recompute aplicarem. |
| Alternativos | Modalidade inexistente; **nenhuma** modalidade ativa com grupo de preço → mensalidade sugerida 0 (sem criar se ≤ 0); grupos inativos são ignorados |
| Pós-condições | Associação M:N atualizada; eventual `Charge` MONTHLY atualizado |
| Código | members service + [`pricing.ts`](../../packages/shared/src/pricing.ts) |

### UC-04 — Cobrança automática diária

| Campo | Conteúdo |
| --- | --- |
| Ator | Sistema (BullMQ) |
| Pré-condições | API a correr; Redis; módulo `payments` ligado |
| Fluxo principal | 1. Cron `0 6 * * *` Europe/Lisbon. 2. Job `ensure-all-monthly`. 3. Para atletas ACTIVE, *ensure* mensalidade do mês com insert `orIgnore` / `ON CONFLICT DO NOTHING`. |
| Alternativos | Módulo desligado → skip; conflito de unicidade → ignora (idempotente) |
| Pós-condições | Cobranças do mês presentes sem duplicar |
| Código | [`billing-monthly.scheduler.ts`](../../apps/api/src/billing/billing-monthly.scheduler.ts) |
| Diagrama | [04-diagramas-de-atividade.md](04-diagramas-de-atividade.md) |

### UC-05 — Registar pagamento (parcial e excesso)

| Campo | Conteúdo |
| --- | --- |
| Ator | Admin |
| Pré-condições | Cobrança PENDING/PARTIAL; valor em cêntimos |
| Fluxo principal (uma cobrança) | 1. Lock `FOR UPDATE` na cobrança. 2. Se valor > em dívida → **400**. 3. Cria `Payment`. 4. Recalcula estado PAID/PARTIAL. 5. Audit + eventual recibo em fila. |
| Fluxo *lump-sum* | `pay-member`: tranca cobranças abertas do membro; inclui apenas `ChargeKind` cujo módulo está ligado (`payments` → REGISTRATION/MONTHLY; `membership` → MEMBERSHIP); ordena por `dueDate` ASC (REGISTRATION antes de MONTHLY); aloca até esgotar; rejeita se total > dívida (**400**). |
| Alternativos | Excesso → **400**; cobrança WAIVED/PAID → **409** |
| Pós-condições | Pagamento(s) gravados; estado da cobrança coerente |
| Código | [`charges.service.ts`](../../apps/api/src/charges/charges.service.ts) |

### UC-06 — Ajustar valor de uma cobrança com motivo

| Campo | Conteúdo |
| --- | --- |
| Ator | Admin |
| Pré-condições | Cobrança PENDING/PARTIAL; motivo não vazio |
| Fluxo principal | 1. `PATCH .../charges/:id/override`. 2. Novo `amountCents` ≥ já pago e ≤ `OVERRIDE_AMOUNT_MAX_CENTS` (100 000 cêntimos = 1000 €). 3. `amountOverridden=true`, `overrideReason`, `overriddenByUserId`. 4. Audit. |
| Alternativos | Estado ≠ PENDING/PARTIAL → **409**; sem motivo → validação; acima do máximo ou &lt; 0 → **400**; abaixo do já pago → **400** |
| Pós-condições | Valor devido atualizado; *suggested* preservado |
| Código | charges `overrideAmount` |

### UC-07 — Reativar atleta

| Campo | Conteúdo |
| --- | --- |
| Ator | Admin |
| Pré-condições | Membro com `status` PAUSED/LEFT → ACTIVE |
| Fluxo principal | 1. PATCH status ACTIVE. 2. `ensureBillingForActiveAthlete`: se nunca teve REGISTRATION → `INSCRICAO`; se reativação e `chargeRegistrationOnReactivate` → `INSC-YYYY-MM`; *ensure* mensalidade do mês. |
| Alternativos | Flags de `BillingSettings` desligadas → não cria segunda inscrição |
| Pós-condições | Atleta ativo; cobranças conforme flags |
| Código | billing-automation `ensureRegistrationIfReactivate` |
| Nota | **A confirmar com o clube** se a taxa de inscrição volta a ser cobrada |

### UC-08 — Editar conteúdo com traduções manuais

| Campo | Conteúdo |
| --- | --- |
| Ator | Editor / Admin |
| Pré-condições | Sessão com papel de backoffice |
| Fluxo principal | 1. Guarda entidade PT. 2. API invalida Redis; mutações em `/api/admin/translations` devolvem `tags` → `useAdminSave` chama `revalidateSite` (pt/en/es/fr). 3. Job debounced `content-translation-refresh`. 4. Opcional: PUT tradução manual por campo/locale. |
| Alternativos | DeepL em falta, erro, timeout público (`PUBLIC_DEEPL_BUDGET_MS` = 2500) → *fallback* PT na leitura (sem gravar PT como tradução); «Gerar com DeepL» não substitui manual sem `overwriteManual: true` (mantém linha manual e reporta) |
| Pós-condições | Conteúdo PT atualizado; traduções coerentes com *hash* |
| Código | content-translations + [`cache-tags.ts`](../../apps/web/src/lib/cache-tags.ts) |

### UC-09 — Repor palavra-passe

| Campo | Conteúdo |
| --- | --- |
| Ator | Utilizador backoffice (ou Super Admin a repor) |
| Pré-condições | Conta existente; SMTP configurado para self-service |
| Fluxo principal | 1. Pedido de reposição. 2. Limites IP Better Auth + por email (Redis). 3. Token; nova palavra-passe ≥ 12; revoga sessões. |
| Alternativos | Limite **IP** (5/300s pedido, 5/60s reset) → **HTTP 429**; limite **por email** (3/15 min) → corpo genérico de sucesso (não revela conta); Super Admin gera palavra-passe temporária por outro fluxo |
| Pós-condições | Palavra-passe atualizada; sessões revogadas no reset self-service |
| Código | [`auth.config.ts`](../../apps/api/src/auth/auth.config.ts), password-reset-throttle |

### UC-10 — Gerir utilizadores e papéis

| Campo | Conteúdo |
| --- | --- |
| Ator | Super Admin, Administrador ou Presidente |
| Pré-condições | Sessão com a área Utilizadores (`sistema.utilizadores`) |
| Fluxo principal | CRUD em `/api/admin/users`; atribuir funções do próprio nível ou abaixo (só o Super Admin atribui SUPER_ADMIN; ADMIN e PRESIDENT atribuem ADMIN, PRESIDENT, EDITOR e sem função); desativar; repor palavra-passe (só em contas de nível inferior, exceto o Super Admin). |
| Alternativos | Não pode eliminar/despromover o último SUPER_ADMIN ativo nem a própria conta de formas proibidas; contas com histórico são anonimizadas |
| Pós-condições | Utilizadores coerentes com RBAC |
| Código | [`users.controller.ts`](../../apps/api/src/users/users.controller.ts) |
