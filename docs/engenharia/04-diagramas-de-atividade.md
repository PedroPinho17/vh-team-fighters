# Diagramas de atividade

Diagramas Mermaid derivados do código. Fluxos adicionais mais antigos (inscrição → conversão, CMS) estão também em [`../activity-diagrams.md`](../activity-diagrams.md); aqui focam-se os fluxos pedidos para o estado actual (billing inteligente, i18n, auth, cache).

## 1. Job diário de cobranças (06:00 Europe/Lisbon)

Fontes: [`billing-monthly.scheduler.ts`](../../apps/api/src/billing/billing-monthly.scheduler.ts), [`billing-automation.service.ts`](../../apps/api/src/billing/billing-automation.service.ts).

```mermaid
flowchart TD
  A[Cron 0 6 * * * Europe/Lisbon] --> B[Enfileira job ensure-all-monthly]
  B --> C{Módulo payments activo?}
  C -->|Não| Z[Termina sem acção]
  C -->|Sim| D[Lista atletas ACTIVE]
  D --> E[Para cada atleta: ensure mensalidade mês Lisboa]
  E --> F[Calcula suggestedMonthly via PriceGroup]
  F --> G{Valor sugerido > 0?}
  G -->|Não| H[Salta criação]
  G -->|Sim| I[INSERT Charge MONTHLY orIgnore / ON CONFLICT DO NOTHING]
  I --> J{Linha inserida?}
  J -->|Não| K[Já existia - idempotente]
  J -->|Sim| L[Cobrança nova PENDING]
  H --> M{Mais atletas?}
  K --> M
  L --> M
  M -->|Sim| E
  M -->|Não| N[Fim]
```

## 2. Alocação de pagamento (oldest-first, FOR UPDATE)

Fonte: [`charges.service.ts`](../../apps/api/src/charges/charges.service.ts) (`recordPayment`, `recordMemberPayment`).

```mermaid
flowchart TD
  A[Admin regista pagamento] --> B{Uma cobrança ou lump-sum membro?}
  B -->|Uma| C[SELECT Charge FOR UPDATE]
  B -->|Membro| D[SELECT cobranças abertas do memberId FOR UPDATE]
  D --> E[Ordena dueDate ASC; REGISTRATION antes MONTHLY; id]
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
  B -->|Não| C{Linha DeepL com sourceHash actual?}
  C -->|Sim| D[Usa DeepL em BD]
  C -->|Não| E[Chama TranslateService / TranslationCache]
  E --> F{Resposta em menos de 2500 ms?}
  F -->|Sim| G[Persiste orIgnore e devolve]
  F -->|Não| H[Fallback texto PT]
  D --> Z[Resposta localizada]
  M --> Z
  G --> Z
  H --> Z
```

## 4. Repor palavra-passe com rate limits

Fontes: [`auth.config.ts`](../../apps/api/src/auth/auth.config.ts), [`password-reset-throttle.ts`](../../apps/api/src/auth/password-reset-throttle.ts).

```mermaid
flowchart TD
  A[Pedido request-password-reset] --> B{Limite endpoint 5/300s?}
  B -->|Excedido| G[Resposta genérica]
  B -->|OK| C{Limite Redis por email 3/15 min?}
  C -->|Excedido| G
  C -->|OK| D[Envia email se conta existir]
  D --> G
  G --> E[Utilizador abre token]
  E --> F{Limite reset-password 5/60s?}
  F -->|Excedido| X[Erro / bloqueio]
  F -->|OK| H[Nova password ≥ 12]
  H --> I[Revoga sessões]
  I --> J[Login possível]
```

## 5. Guardar no admin → revalidação em 4 línguas

Fontes: serviços CMS + [`cache-tags.ts`](../../apps/web/src/lib/cache-tags.ts); tags **agnósticas de locale** (uma revalidação limpa pt/en/es/fr).

```mermaid
flowchart TD
  A[Editor guarda conteúdo PT] --> B[API persiste entidade]
  B --> C[Apaga chaves Redis públicas afectadas]
  C --> D[Devolve lista de tags Next]
  D --> E[Web chama revalidateTag por cada tag]
  E --> F[Caches pt/en/es/fr dessa tag invalidados]
  B --> G[Enfileira content-translation-refresh debounce 5s]
  G --> H[Actualiza DeepL stale para en/es/fr]
```
