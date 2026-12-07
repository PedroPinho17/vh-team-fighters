# Questões em aberto

Itens que **não** devem ser inventados no código nem apresentados como decisão fechada. Marca: **A confirmar com o clube** para negócio; dívida técnica para engenharia.

## 1. Negócio — A confirmar com o clube

| # | Questão | Evidência no código |
| --- | --- | --- |
| Q1 | Preço definitivo do grupo **Jiu Jitsu** (seed com `amountPendingConfirmation: true`) | Migração [`1766400000000-SmartBilling.ts`](../../packages/database/src/migrations/1766400000000-SmartBilling.ts); UI «Valor a confirmar com o treinador» |
| Q2 | Regras de **cintos / graduações** por modalidade (não existem entidades) | Apenas `Person.titles` texto livre |
| Q3 | Regras de **seguro** desportivo (não há campos/API) | Pesquisa no repo sem domínio de seguro |
| Q4 | O **«Nº sócio»** (`memberNumber`) é o mesmo que o número de atleta? | Campo único opcional em Member; NEVER_TRANSLATE |
| Q5 | Cobrar **taxa de inscrição na reativação** (`chargeRegistrationOnReactivate`)? | [`BillingSettings`](../../packages/database/src/entities/billing-settings.entity.ts); default `false` |
| Q6 | **Prorata do primeiro mês** (`prorateFirstMonth`)? | Default `false`; UI «a confirmar» |
| Q7 | Um **pagamento pode cobrir vários atletas**? | Hoje não: `pay-member` é por um `memberId` |
| Q8 | Política de **retenção** de AuditLog, backups e dados de menores | Ops/GO_LIVE; sem política formal no código |
| Q9 | Valor definitivo da **taxa de inscrição** (`registrationFeeCents`, seed 2500) | BillingSettings |
| Q10 | Quais módulos devem ir **ligados em produção** no dia D | Defaults em `MODULE_FLAG_DEFAULTS` |

## 2. Dívida técnica / estado Parcial

| Item | Notas |
| --- | --- |
| Formulários admin sem `aria-invalid` completo | [`ux-checklist.md`](../ux-checklist.md) — várias páginas **Parcial** |
| Lembretes só manuais | Sem cron de `email_reminders` (contrasta com billing diário) |
| `TrainingSlot.modality` texto + `modalityId` | Desnormalização transitória |
| `SiteSettings.navigationLinks` vs `NavItem` | Dois modelos de navegação |
| `docs/requirements.md` antigo | RNF-11 dizia cron de cobranças «a implementar» — **obsoleto** face a ADR-08; usar esta pasta `engenharia/` |
| Rate limit Nest vs XFF | Documentado em [10-seguranca.md](10-seguranca.md) |
| Portal do atleta / pagamento online | Fora de âmbito |
| Cobertura web sem piso | Só API tem thresholds |

## 3. Funcionalidades futuras explícitas no código

Comentários / defaults marcam `payments`, `membership`, `email_reminders`, `public_chat`, `admin_assistant` como módulos que podem estar desligados por omissão — activar só quando o clube e a operação estiverem prontos.
