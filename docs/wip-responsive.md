# Responsivo — estado do trabalho

Atualizado: 8 de dezembro de 2026. Detalhe por página e largura em [`responsive-audit.md`](responsive-audit.md).

## Feito

- **Base:** viewport sem bloqueio de zoom e com `interactive-widget=resizes-content`; margens de segurança (`env(safe-area-inset-*)`) no `body`, barras fixas, gavetas, diálogos e botões flutuantes; `dvh` em vez de `vh`; palavras longas partem; campos a 16 px no telemóvel (já existia).
- **Site público:** cabeçalho e menu móvel com margens de segurança (menu já tinha foco preso, Escape, `aria-expanded`, bloqueio de scroll); «Dúvidas» e «Nova versão disponível» sem sobreposição em 320 px; «Instalar aplicação» no rodapé e no menu móvel (só quando a instalação é possível), sem botão flutuante nem diálogo automático; rodapé com espaço para o chat e o aviso de versão; ligações e filtros com 44 px; mapa sem altura fixa.
- **Autenticação:** login, esqueci-me, nova palavra-passe e alterar palavra-passe cabem em 320 px e em telemóvel deitado; «Password» passou a «Palavra-passe».
- **Backoffice:** menu em gaveta abaixo de `lg` (`AdminMobileNav`, foco preso); cabeçalhos das páginas quebram linha; listas CMS empilham; `ResponsiveTable` em todas as tabelas (cartões abaixo de `md`, coluna de ações fixa quando a tabela desliza); `AdminFilters` (filtros dobráveis); `AdminModal` como folha de ecrã inteiro com `ModalActions` fixas; `AdminDrawer` na gaveta de detalhe; formulários a 2 colunas só a partir de `md`; botões de 44 px em ecrãs táteis; «Instalar aplicação» no rodapé do menu lateral (mesmas regras de visibilidade).
- **PWA:** diálogo próprio em pt-PT (foco preso, Escape); Chromium via `beforeinstallprompt`; iOS Safari com passos Partilhar → Adicionar ao ecrã principal. Removido `@khmyznikov/pwa-install`.
- **Revisão (8 dez.):** alvos de toque reduzidos só com rato (`pointer-fine`), também no menu lateral, filtros e separadores, para tablets táteis manterem 44 px; foco do teclado deixa de ficar escondido atrás da coluna de ações fixa; diálogos com um só nome acessível (`aria-labelledby`); destaque da linha nos sócios volta a desvanecer devagar.
- **Testes novos (web):** `responsive-table.spec.tsx` (9), `admin-mobile-nav.spec.tsx` (5), `admin-drawer.spec.tsx` (3), `admin-filters.spec.tsx` (1), `site-header.mobile-menu.spec.tsx` (4) e mais 1 em `site-header.spec.tsx`.

## Gates (todos a passar)

| Gate | Resultado |
| --- | --- |
| `pnpm lint` | OK — 0 erros (7 avisos antigos, em linhas não alteradas) |
| `pnpm typecheck` | OK |
| `pnpm test` | OK — API 1801, web 615, base de dados 57 |
| `pnpm test:cov` | OK — API 90,3 % instruções / 78,38 % ramos / 90,02 % funções / 92,05 % linhas; limites inalterados |
| `pnpm audit --audit-level=high` | OK — 0 altas (2 baixas, 27 moderadas) |
| `NEXT_STANDALONE=false pnpm build` | OK — 4/4 tarefas |

## Por fazer (fora do âmbito deste ramo; já existiam em `main`)

- Erros de hidratação intermitentes em páginas públicas em `next dev` (já existiam; não ligados ao layout).
- Sem testes e2e: o projeto não tem ferramenta para isso. As verificações por largura foram feitas com uma ferramenta local fora do repositório (descrita na auditoria).
