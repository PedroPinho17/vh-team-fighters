# Documentação de engenharia — índice

Material de engenharia de software do monorepo **VH Team Fighters**, derivado do código, das migrações, dos testes e da CI. Identificadores de código, tabelas e colunas mantêm-se exactamente como no repositório. Língua: português europeu (pt-PT).

Documentação anterior em [`docs/`](../README.md) (por exemplo [`requirements.md`](../requirements.md)) continua disponível; esta pasta `docs/engenharia/` é a versão completa e alinhada ao estado actual do código (incluindo faturação automática e `heroImageMode`).

## Ordem de leitura recomendada

| Ordem | Documento | Conteúdo |
| --- | --- | --- |
| 1 | [01-visao-e-ambito.md](01-visao-e-ambito.md) | Clube, problema, *stakeholders*, âmbito e glossário |
| 2 | [02-requisitos.md](02-requisitos.md) | RF / RNF (MoSCoW + estado), rastreabilidade |
| 3 | [03-casos-de-uso.md](03-casos-de-uso.md) | Actores, diagramas e casos de uso detalhados |
| 4 | [04-diagramas-de-atividade.md](04-diagramas-de-atividade.md) | Fluxos críticos (billing, pagamento, i18n, auth, cache) |
| 5 | [05-modelo-de-dados.md](05-modelo-de-dados.md) | ER, tabelas, normalização, desnormalizações, migrações |
| 6 | [06-arquitetura.md](06-arquitetura.md) | Contexto/contentores, monorepo, auth, cache, jobs |
| 7 | [07-decisoes-de-arquitetura.md](07-decisoes-de-arquitetura.md) | ADRs datados pelo *git log* |
| 8 | [08-api.md](08-api.md) | Inventário de *endpoints* |
| 9 | [09-testes-e-qualidade.md](09-testes-e-qualidade.md) | Estratégia de testes, cobertura, CI, *gates* |
| 10 | [10-seguranca.md](10-seguranca.md) | Ameaças, controlos implementados e pendentes |
| 11 | [11-operacao.md](11-operacao.md) | Setup local Windows, variáveis, deploy, *troubleshooting* |
| 12 | [12-questoes-em-aberto.md](12-questoes-em-aberto.md) | Perguntas de negócio e dívida técnica |

## Como usar este material

- Cada afirmação de comportamento deve poder ser confirmada no código citado (ligações relativas).
- Regras de negócio ainda não decididas com o clube estão em [12-questoes-em-aberto.md](12-questoes-em-aberto.md), marcadas **A confirmar com o clube**.
- Existe um teste em `@vh/database` que falha se o documento do modelo de dados deixar de mencionar uma entidade ou uma migração registada no pacote.

## Documentação operacional relacionada

- [`../GO_LIVE.md`](../GO_LIVE.md) — checklist de produção
- [`../RUNBOOK.md`](../RUNBOOK.md) — operação e problemas frequentes
- [`../ux-checklist.md`](../ux-checklist.md) — UX admin e jargão pt-PT
- [`../../docker/COOLIFY.md`](../../docker/COOLIFY.md) — deploy Coolify
