# Auditoria responsiva — `apps/web`

Estado: dezembro de 2026, ramo `feat/responsive`. Copy em pt-PT (AO90), sem emojis, mantendo cores, tipos de letra e escala de espaçamento.

## Como foi medido

- Larguras: 320, 360, 390, 414, 768, 1024, 1280, 1440, 1920 e telemóvel deitado (844×390).
- Ferramenta local (fora do repositório): Chrome sem janela controlado por script, contra `next dev` em `http://127.0.0.1:3000`. Nas páginas do backoffice a sessão e as respostas da API foram simuladas (atletas com nomes e emails longos, 12 linhas, cobranças, planos), sem credenciais reais.
- Por página e largura: deslocamento horizontal (`scrollWidth > clientWidth`), elementos fora do ecrã fora de caixas com scroll, áreas de toque < 44×44 (abaixo de 768 px), texto < 12 px, campos com letra < 16 px (zoom no iOS), diálogos maiores do que o ecrã e se a ação principal fica visível, elementos fixos sobrepostos.
- O repositório não tem Playwright nem outra ferramenta e2e; por isso não foram acrescentados testes e2e. Os testes novos são de componente (Vitest + Testing Library).

Severidade: **Alta** (impede uma tarefa), **Média** (custa a usar), **Baixa** (polimento).

## Problemas encontrados e correção

### Base (todas as páginas)

| Página / componente | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| `app/layout.tsx` (viewport) | Sem `interactive-widget`: no Android o teclado tapa botões fixos no fundo | telemóveis | Média | `interactiveWidget: "resizes-content"`. Já não tinha `maximum-scale` nem `user-scalable=no` |
| `globals.css` | `viewport-fit=cover` sem margens de segurança: conteúdo sob o entalhe com o telemóvel deitado | 844×390 | Média | `body` com `padding-left/right: env(safe-area-inset-*)`; utilitários `px-safe`, `pt-safe`, `pb-safe`, `bottom-safe`, `left-safe`, `right-safe` para barras e botões fixos |
| `globals.css` | Palavras longas (emails) podiam alargar a página | 320 | Baixa | `overflow-wrap: break-word` no `body`; `min-w-0` nos filhos flex onde faltava |
| Layouts de altura total | `min-h-screen` / `h-screen` (100vh) cortam no Safari móvel com a barra de endereço | telemóveis | Baixa | `min-h-dvh` / `h-dvh` |
| Campos de formulário | Letra 14 px fazia zoom no iOS | < 768 | — | Já resolvido antes (regra global 16 px abaixo de 768). Confirmado: 0 campos < 16 px em todas as páginas |

`body { overflow-x: clip }` mantém-se como rede de segurança, mas a medição não encontrou nenhum elemento a sair do ecrã em nenhuma página e largura (antes e depois), por isso não está a esconder nenhuma causa.

### Site público

| Página / componente | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| Cabeçalho fixo | Sem margem do entalhe / barra de estado (app instalada) | 844×390, PWA | Média | `pt/pl/pr` com `env(safe-area-inset-*)`; espaçador e gaveta passam a `5rem + inset` |
| Menu móvel | Já tinha foco preso, Escape, `aria-expanded`, bloqueio de scroll e página `inert` | — | — | Mantido; acrescentado `overscroll-contain` e margem inferior do indicador de início. Testes novos |
| Botão «Dúvidas» | `bottom-3`/`inset-x-3` fixos, sem margem de segurança | telemóveis | Baixa | `bottom-safe left-safe right-safe`; altura máxima do painel desconta os insets; perguntas sugeridas com 44 px |
| Botão flutuante «Instalar aplicação» | No mesmo fundo que «Dúvidas»; a 320 px os dois quase se tocavam | 320–360 | Média | Canto inferior esquerdo, no máximo metade do ecrã; abaixo de `sm` mostra ícone + «Instalar» (nome acessível completo) |
| Aviso «Nova versão disponível» | Em `sm+` ficava em `bottom-6 left-6`, por cima do botão «Instalar aplicação» | ≥ 640 | Média | Sempre acima da linha dos botões flutuantes (`inset + 3,75rem`), com margens de segurança |
| Rodapé | Os botões flutuantes tapavam «Privacidade», «Contactos» e «Instalar aplicação» no fim da página | telemóveis | Média | Margem inferior extra no rodapé abaixo de `sm` |
| Mapa (contactos) | Altura fixa `h-64` podia cortar o aviso + botões a 320; botões com 40 px | 320 | Baixa | `min-h-64`; botões com 44 px |
| Ligações soltas (Como chegar, telefone, WhatsApp, Instagram, «Ver horários», «Ver todos», voltar) | Áreas de toque de 20–36 px | < 768 | Média | `inline-flex min-h-11` |
| Filtros do horário (início) | Botões com 30 px | < 640 | Baixa | 44 px abaixo de `sm` |
| Hero (modos fundo e destaque), grelhas, planos, eventos/notícias | Já empilhavam a 1 coluna; sem overflow medido | — | — | Sem alterações |
| Tabela de horários | Já mostrava cartões por dia abaixo de `md` | — | — | Sem alterações |
| Banner de cookies | Não existe no projeto (só o cookie de idioma, sem banner) | — | — | Nada a fazer |

### Autenticação

| Página | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| Login, esqueci-me, nova palavra-passe, alterar palavra-passe, erro, 404 | `min-h-screen` sem margem vertical: com o teclado aberto o cartão encostava às bordas | telemóveis, 844×390 | Média | `min-h-dvh` + `py-8`; cartão com `p-5` (`p-7` a partir de `sm`) para caber em 320 |
| Login | Etiqueta «Password» (inglês) | todas | Baixa | «Palavra-passe» |
| Mostrar/ocultar palavra-passe | Já existia (`PasswordInput`) | — | — | Mantido |

Não há página pública de registo; a inscrição pública é o formulário em `/contactos`, já em coluna única no telemóvel.

### Backoffice — estrutura

| Página / componente | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| Barra lateral | Passava a gaveta só abaixo de `md`: entre 768 e 1023 a barra de 256 px deixava pouco espaço às tabelas | 768–1023 | Alta | Gaveta abaixo de `lg`, barra fixa a partir de `lg` |
| Gaveta do menu | Sem foco preso (Tab saía para a página por trás) | < lg | Média | Novo `AdminMobileNav`: foco em «Fechar menu», Tab preso, Escape, toque fora, bloqueio de scroll e foco devolvido ao botão do menu |
| Cabeçalhos das páginas | `flex justify-between` sem `flex-wrap`; título de 48 px | 320–414 | Média | `flex-wrap`; título `text-4xl` até `sm` |
| Botão «Assistente» | Tapava as ações da última linha | telemóveis | Média | `pb-24` no conteúdo abaixo de `md` (e com o atalho visível); margens de segurança |
| Badge de desenvolvimento do Next | Canto inferior esquerdo, só em `next dev` | dev | Baixa | O `pb-24` deixa as últimas ações acima dele; no site público o botão «Instalar» não aparece em `127.0.0.1` (sem service worker) |
| Listas CMS (modalidades, eventos, notícias, FAQ, galeria, pessoas, horários, patrocinadores, associação, história) | Título + ações na mesma linha: a 320 o texto ficava esmagado | 320–414 | Média | Linha empilha abaixo de `sm`, botões a toda a largura, `min-w-0` no texto |
| Menu (itens aninhados) | Recuo fixo de 28 px por nível | 320 | Baixa | 12 px por nível abaixo de `sm` |
| Formulários CMS | `p-5` apertado a 320 | 320 | Baixa | `p-4` até `sm` |

### Backoffice — tabelas

| Tabela | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| Atletas / Sócios (`members-grid`) | Tabela de 720 px com scroll lateral; «Detalhe/Editar/Arquivar» fora do ecrã | < 768 | Alta | `ResponsiveTable`: cartões com nome, estado, plano, pagamento, atraso, contacto e ações a toda a largura |
| Pagamentos (cobranças) | 960 px; ações escondidas à direita | < 1024 | Alta | Idem; valor / pago / em falta no cartão |
| Planos, Utilizadores, Traduções, Grupos de preços, tabelas do Assistente | 480–820 px com scroll lateral | < 768 | Média | Idem |
| Inscrições | Seleção só com rato (linha clicável sem teclado); detalhe longe da lista no telemóvel | todas | Média | Linha seleciona com clique, Enter ou Espaço; cartão com «Ver inscrição»; no telemóvel o painel de detalhe entra no ecrã |
| Filtros (atletas, sócios, pagamentos, traduções) | Grelhas de 4–6 filtros ocupavam o ecrã inteiro antes da lista | < 768 | Média | `AdminFilters`: pesquisa sempre visível, restantes atrás de «Filtros (n ativos)» |
| Filtro de pagamento e atalhos de período | Botões de 30–40 px; atalhos com 11 px | < 640 | Baixa | 44 px; 12 px |

### Backoffice — diálogos e gaveta

| Componente | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| `AdminModal` («Novo registo», «Nova cobrança», «Novo utilizador», …) | `max-h-[90vh]` com tudo a deslizar: o botão «Criar» nunca estava visível sem deslizar, em nenhuma largura; título e «Fechar» desapareciam ao deslizar | todas | Alta | Folha de ecrã inteiro abaixo de `sm`; cabeçalho fixo (título + X); só o corpo desliza; `ModalActions` fixa os botões no fundo; `max-w-md/lg/2xl` e 90 dvh a partir de `sm`; bloqueio do scroll da página |
| Lógica de foco do `AdminModal` | — | — | — | Mantida tal e qual (primeiro campo, Tab preso, Escape, foco devolvido), agora no hook partilhado `useDialogFocus` |
| Gaveta de detalhe do atleta/sócio | Sem foco preso nem foco inicial; «Editar»/«Arquivar» só no fim do conteúdo | todas | Média | `AdminDrawer`: ecrã inteiro no telemóvel, painel `max-w-md` a partir de `sm`, rodapé fixo com «Editar»/«Arquivar», foco preso; com um diálogo por cima, Escape e Tab passam a esse diálogo |
| Formulários | 2 colunas a partir de `sm` | 640–767 | Baixa | 2 colunas a partir de `md`, 1 abaixo |
| Área de fotografia (`KrajeeFileInput`) | Botões «Trocar» e «Remover» com 32 px; texto 11 px | < 640 | Baixa | 44 px abaixo de `sm`; 12 px |
| Separadores de idioma (PT/EN/ES/FR) | 36 px | < 640 | Baixa | 44 px abaixo de `sm` |

## Padrão de tabela reutilizável

`apps/web/src/components/admin/responsive-table.tsx` — `ResponsiveTable<T>`:

- `columns`: `{ key, header, cell(row), card?: "title" | "badge" | "field" | "hidden", cardLabel?, className?, headerClassName?, sortable? }`.
- `rows`, `rowKey`, `label` (nome acessível da tabela e da lista de cartões), `actions(row)` (última coluna e botões do cartão), `actionsHeader` («Ações»).
- `breakpoint` (`md` por omissão, `lg` nas Inscrições, `xl` em Atletas, Sócios e Pagamentos), `minTableWidth` (scroll lateral só como recurso), `stickyFirstColumn`, `variant` (`panel` | `plain`).
- Seleção: `onSelect`, `isSelected`, `selectLabel`. Ordenação: `sort`, `onSortChange` (cabeçalhos com `aria-sort`; nos cartões, lista «Ordenar por»). Estado vazio: `empty`. Destaque: `rowClassName`, `rowProps`.
- As duas vistas estão no HTML e o CSS escolhe uma, por isso não há diferença entre servidor e cliente nem salto na hidratação. Carregamento, vazio e paginação continuam com `AdminListBody`, `TableSkeleton` e `Pager`.

Aplicado em: Atletas, Sócios, Pagamentos, Planos, Utilizadores, Inscrições, Traduções, Definições › Pagamentos (grupos de preços) e tabelas do Assistente.

## Por fazer / limitações

- Erros de hidratação intermitentes em páginas públicas em `next dev` (aparecem também antes destas alterações; não estão ligados ao layout). Ficam por investigar à parte.
- O diálogo de instalação passou a ser próprio (pt-PT, foco preso, Escape). O botão flutuante e o auto-open foram removidos; a entrada fica no rodapé, no menu móvel e no rodapé do backoffice, só quando a instalação é possível.
- Não há testes e2e (o projeto não tem ferramenta para isso); as verificações por largura foram feitas com a ferramenta local descrita acima.

## Resultados da medição

Depois das alterações, em todas as 46 rotas (15 públicas, 3 de autenticação, 28 do backoffice) × 10 tamanhos:

- Deslocamento horizontal da página: 0. Elementos fora do ecrã: 0. Campos com letra < 16 px abaixo de 768: 0. Texto < 12 px: 0.
- Áreas de toque < 44 px abaixo de 768: 0 (a última, «Como chegar» na faixa de informação do início, foi corrigida depois da medição).
- Em ecrãs táteis de 640 px ou mais (tablets, telemóvel deitado) os botões compactos mantêm 44 px; com rato passam a 36 px a partir de `sm`.

| Verificação | 320 | 360 | 390 | 414 | 768 | 1024 | 1280 | 1440 | 1920 | 844×390 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Início: sem deslocamento; «Instalar» (esquerda) e «Dúvidas» (direita) sem sobreposição | OK | OK | OK | OK | OK | OK | OK | OK | OK | OK |
| Login: cartão cabe, «Entrar» visível | OK | OK | OK | OK | OK | OK | OK | OK | OK | OK |
| `/admin/atletas`: vista | cartões | cartões | cartões | cartões | tabela | tabela | tabela | tabela | tabela | tabela |
| `/admin/atletas`: «Detalhe» visível sem deslizar para o lado | OK | OK | OK | OK | OK¹ | OK¹ | OK | OK | OK | OK¹ |
| Gaveta de detalhe: cabe, «Fechar» e «Editar» visíveis | OK | OK | OK | OK | OK | OK | OK | OK | OK | OK |
| «Novo registo»: cabe, «Criar» e «Fechar» visíveis sem deslizar | OK | OK | OK | OK | OK | OK | OK | OK | OK | OK |

¹ A tabela desliza dentro da sua caixa e a coluna «Ações» fica fixa à direita.

Antes: «Criar» em «Novo registo» e «Editar»/«Arquivar» na gaveta nunca estavam visíveis sem deslizar (em nenhuma largura); a coluna de ações das tabelas largas ficava fora do ecrã abaixo de 1280 px; 1 a 28 áreas de toque abaixo de 44 px por página no telemóvel.

## Reverificação (13 de dezembro de 2026)

Mesma ferramenta local, só no site público e no login (o backoffice não foi medido de novo: precisa de sessão), em PT e FR (as legendas mais longas), a 320, 360, 414, 768, 1024 e 1280 px. O conteúdo mudou desde a medição anterior e apareceram dois casos:

| Página / componente | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| Rodapé (todas as páginas) | Email do clube com `whitespace-nowrap`: a coluna de contactos alargava a página 32 px | 1024 | Média | O email quebra onde for preciso (`overflow-wrap: anywhere`, `min-w-0`) |
| Lutadores | Grelha com colunas de 340 px no mínimo: mais largas do que o ecrã | 320 | Média | `minmax(min(340px, 100%), 1fr)` |
| Início: cartão «Próximo treino» | Ao lado dos números em PT, por baixo em FR/ES (legendas mais longas) | ~1200 | Baixa | Disposição por largura da coluna (container query de 38rem), igual nas quatro línguas (PR #102) |

Testes de componente para os três casos (`site-footer.spec.tsx`, `fighters-roster.spec.tsx`, `home-hero.spec.tsx`).

### Backoffice (13 de dezembro de 2026)

40 rotas × 320, 375, 414, 768, 1024 e 1280 px, com sessão de Super Admin e respostas da API simuladas (12 linhas, nomes e emails longos). Além do deslocamento horizontal, a ferramenta passou a procurar controlos e textos visíveis que se sobrepõem (ignora o que está dentro de caixas com scroll, elementos fixos e secções fechadas).

| Página / componente | Problema | Largura | Sev. | Correção |
| --- | --- | --- | --- | --- |
| Pagamentos (filtros) | Os atalhos «Mês atual / Ano atual / Todos» do período ficavam por cima de «Tipo» e «Estado» | 1024–1279 | Média | `MonthField` decide pela largura do próprio campo (container query de 26rem): atalhos ao lado só se couberem, senão por baixo |
| Atletas / Sócios (filtro do período) | Um único botão «Mês atual» sozinho numa caixa larga | < 640 | Baixa | Os atalhos ocupam a largura do campo quando estão por baixo |
| Atletas, Sócios, Pagamentos (tabelas) | Ao lado da barra lateral, a tabela deslizava e a coluna «Ações» fixa tapava «Estado», «Plano» e «Pagamento» | 768–1279 | Média | `ResponsiveTable` com `breakpoint="xl"`: cartões até 1280 px |
| Layout do backoffice | Aviso de hidratação do React no script com `nonce` (o browser esconde o atributo depois de carregar) | todas | Baixa | `suppressHydrationWarning` só nesse script |

Depois das correções: deslocamento horizontal 0; sobreposições 0, à exceção do contador «0/500» do Assistente, que fica de propósito dentro da caixa de texto.
