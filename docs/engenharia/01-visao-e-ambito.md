# Visão e âmbito

## 1. O clube

O **VH Team Fighters** é um clube de artes marciais / *kickboxing* (e modalidades associadas no catálogo, por exemplo Striking e Jiu Jitsu). Precisa de:

1. um **site público** institucional (apresentação, horários, notícias, contactos, pedido de inscrição);
2. um **backoffice** para a direção e a equipa editorial editarem conteúdo sem programar;
3. uma **operação de clube** (atletas, sócios, cobranças e pagamentos manuais registados no balcão).

O software neste repositório cobre as três faces num monorepo: site Next.js, API NestJS e PostgreSQL como fonte de verdade.

Fontes: [`README.md`](../../README.md), entidades em [`packages/database/src/entities/index.ts`](../../packages/database/src/entities/index.ts).

## 2. Problema

Sem esta plataforma, o clube depende de páginas estáticas difíceis de atualizar, de folhas de cálculo para mensalidades e de processos manuais dispersos para inscrições e media. O sistema atual:

- centraliza o CMS e a faturação no mesmo domínio e na mesma base de dados;
- permite ligar ou desligar módulos (`ModuleFlag`) sem *deploy* de código novo;
- traduz conteúdo público (pt / en / es / fr) com DeepL e *overrides* manuais;
- gera cobranças mensais de forma idempotente (job diário + operações admin).

## 3. Stakeholders

| Stakeholder | Papel no negócio | Relação com o sistema |
| --- | --- | --- |
| **Direção** | Decide preços, módulos e utilizadores | Tipicamente `SUPER_ADMIN` ou `ADMIN` no backoffice |
| **Treinador** | Conhece modalidades, horários e atletas | Pode ser `EDITOR` (conteúdo) ou `ADMIN` (operações); não há papel `STAFF` no código |
| **Admin** | Opera atletas, cobranças e pagamentos | `UserRole.ADMIN` — ver [auth.guard.ts](../../apps/api/src/auth/auth.guard.ts) |
| **Editor** | Gere conteúdos do site | `UserRole.EDITOR` — sem faturação nem gestão de utilizadores |
| **Atleta / encarregado de educação** | Treina ou representa um menor | Entidade `Member` / pedido `Enrollment`; **sem início de sessão** no sistema |
| **Visitante** | Consulta o site ou pede inscrição | Rotas `/api/public/*` e páginas Next.js |

O papel `UserRole.NONE` existe para contas autenticadas sem acesso ao backoffice (`GET /api/me` apenas).

## 4. Âmbito

### Dentro do âmbito (implementado no código)

- Site público com CMS (home, navegação, páginas, modalidades, horários, pessoas, contactos, módulos opcionais).
- Pedido de inscrição com consentimento RGPD e notificação por email.
- Autenticação Better Auth (palavra-passe + chaves de acesso), papéis e gestão de utilizadores (`SUPER_ADMIN`).
- Ficha de `Member` (atleta e/ou sócio), modalidades (`MemberModality`), planos, grupos de preço, cobranças e pagamentos.
- Job diário de *ensure* de mensalidades (06:00 `Europe/Lisbon`).
- Traduções `ContentTranslation` + cache DeepL + revalidação por *tags* Next.js.
- Media via URL pré-assinada S3-compatível.
- Health/ready, Docker, CI e *smoke* de compose.

### Fora do âmbito atual

- Portal de início de sessão para atleta/sócio.
- Gateway de pagamento online (Stripe, Multibanco automático, etc.).
- Papel `STAFF` distinto de Editor/Admin.
- Domínio de graduações/cintos ou seguros como entidades de faturação (não existem no esquema).
- Um único pagamento a cobrir vários atletas (o código aloca por `memberId`).

Detalhe das questões de negócio ainda abertas: [12-questoes-em-aberto.md](12-questoes-em-aberto.md).

## 5. Glossário

| Termo | Significado neste projeto | Código / tabela |
| --- | --- | --- |
| **Atleta** | `Member` com `isAthlete = true` | [`member.entity.ts`](../../packages/database/src/entities/member.entity.ts) |
| **Sócio** | `Member` com `isMember = true`; pode coexistir com atleta | mesmo |
| **Nº sócio** | Campo `memberNumber` (único, opcional) | **A confirmar com o clube** se coincide com «número de atleta» |
| **Modalidade** | Entrada do catálogo (`Modality`) com *slug* e `priceGroupId` | [`modality.entity.ts`](../../packages/database/src/entities/modality.entity.ts) |
| **Grupo de preço** | `PriceGroup`: `monthlyPriceCents`, `addOnPriceCents`, `amountPendingConfirmation` | [`price-group.entity.ts`](../../packages/database/src/entities/price-group.entity.ts) |
| **Inscrição (pedido)** | Pedido público `Enrollment` | [`enrollment.entity.ts`](../../packages/database/src/entities/enrollment.entity.ts) |
| **Inscrição (taxa)** | Cobrança `ChargeKind.REGISTRATION` (período `INSCRICAO` ou `INSC-YYYY-MM`) | [`enums.ts`](../../packages/database/src/enums.ts), faturação |
| **Mensalidade** | Cobrança `ChargeKind.MONTHLY` com `period` `YYYY-MM` | [`charge.entity.ts`](../../packages/database/src/entities/charge.entity.ts) |
| **Cobrança** | `Charge` — valor devido (`amountCents`), estado, vencimento | mesmo |
| **Pagamento** | `Payment` — valor recebido ligado a uma cobrança e a um membro | [`payment.entity.ts`](../../packages/database/src/entities/payment.entity.ts) |
| **Graduação** | Não modelada; títulos de pessoa (`Person.titles`) são texto livre | [`person.entity.ts`](../../packages/database/src/entities/person.entity.ts) |
| **Plano** | `Plan` `TRAINING` ou `MEMBERSHIP` (legado / quotas de associação) | [`plan.entity.ts`](../../packages/database/src/entities/plan.entity.ts) |
| **Módulo** | *Feature flag* `ModuleFlag` | [`module-flag.entity.ts`](../../packages/database/src/entities/module-flag.entity.ts) |
