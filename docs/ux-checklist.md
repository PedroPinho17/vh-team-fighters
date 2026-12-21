# Checklist UX — VH Team Fighters

Critérios de formulários e basicos da app para o site público e o backoffice (`apps/web`). Copy em **pt-PT**, sem emojis, sem alterar o design visual existente.

Usar esta lista em novas features e em revisões. Estados: **OK** (cumprido) e **Parcial** (falta `aria-invalid` por campo, ou outro critério ainda em aberto).

---

## 1. Campos de password

| Critério | Estado |
| --- | --- |
| Componente partilhado `<PasswordInput>` com botão olho (mostrar/ocultar) | OK |
| `aria-label` «Mostrar palavra-passe» / «Ocultar palavra-passe», `aria-pressed`, `type="button"` | OK |
| Acessível por teclado; não perde a posição do cursor; volta a ocultar após submit | OK |
| Aviso Caps Lock («Caps Lock está ativo») via `getModifierState` | OK |
| Autocomplete correcto (`username` / `current-password` / `new-password`) | OK |
| Alterar password: atual + nova + confirmar, regras em direto (mín. 12 = Better Auth), coincidência, força, toast de sucesso | OK |
| Sessões noutros dispositivos: a API usa sempre `revokeOtherSessions: true` (perfil informa o utilizador) | OK |
| «Esqueci-me da palavra-passe»: pedido + página de token + reset, rate limit, mensagem genérica | OK |

Páginas: `/admin/login`, `/admin/forgot-password`, `/admin/reset-password`, `/admin/change-password`, `/admin/segundo-fator`, `/admin/perfil`. Repor password de utilizador (Super Admin) continua a gerar password temporária por email (fluxo administrativo, não o self-service).

---

## 2. Formulários (checklist por campo / formulário)

| Critério | Notas |
| --- | --- |
| Datas e números via `getFormat(lang)` / `useFormat()` (`@/lib/format`); fuso Europe/Lisbon, EUR | Site: idioma activo; admin/CSV/emails: pt-PT |
| Datas: `DateField` (máscara dd/mm/aaaa + calendário date-fns); horas: `TimeField` (24 h) | Valores API em ISO; copy i18n |
| Imagens: `FileUpload` (arrastar, pré-visualizar, cortar quando aplicável); copy i18n | Substitui inputs ficheiro soltos |
| `Label` ligado ao input (`htmlFor` / `id`) | Usar `FieldLabel` |
| Marcador de obrigatório (`*` + texto para leitores de ecrã) | `FieldLabel required` |
| `type` / `inputMode` / `autoComplete` correctos (email, tel, NIF numérico, date) | Por campo |
| Enter submete; botão com loading e `disabled` (anti double-submit) | `useAdminSave` / `busy` |
| Erros de validação da API em pt-PT ao nível do campo; foco no primeiro inválido; `aria-invalid` + `aria-describedby` | `FieldError` + `focusFirstInvalidField`; em formulários novos, `useFieldErrors(prefixo)` (`field(nome)` dá `aria-invalid` + `aria-describedby`, `show(erros, form)` foca o primeiro inválido, `routeApiErrors` põe as mensagens da API no campo certo) |
| Sem balões nativos do browser: `noValidate` no `<form>` e mensagens próprias em pt-PT (sem `reportValidity`) | Validadores puros por formulário, testados |
| Valores preservados em erro | Estado controlado |
| Aviso de alterações por guardar em edições admin | `useUnsavedChangesWarning` / `useDirtyState` |
| Acções destrutivas: confirmação com o nome do item | `confirm` / `confirmDanger` + `buildDeleteConfirm` |
| Dinheiro: aceitar `35,00` e `35.00`; formatar EUR | `EuroInput` / `eurosInputToCents` |
| Trim de texto; email em minúsculas | `normalizeTextInput` |

### Estado por página / formulário

| Página / formulário | Estado | Notas |
| --- | --- | --- |
| Login (`/admin/login`) | OK | PasswordInput, forgot link, double-submit, `next` após sessão |
| Esqueci-me (`/admin/forgot-password`) | OK | Mensagem genérica |
| Reset (`/admin/reset-password`) | OK | Token inválido/expirado |
| Alterar password obrigatória | OK | Regras em direto + força |
| Login — segundo fator | OK | Passo do código depois da palavra-passe: 6 dígitos (`inputMode="numeric"`, `autoComplete="one-time-code"`), «Receber código por email» (campo próprio, «Enviar outro código», mensagens de código expirado e de demasiadas tentativas), alternar para código de recuperação ou aplicação, `FieldError` + `aria-invalid` + foco, «Voltar» |
| Segundo fator (`/admin/segundo-fator`) | OK | Palavra-passe → código QR + chave manual em grupos de 4 → código de 6 dígitos → códigos de recuperação (copiar / descarregar, confirmação «Guardei» obrigatória); alternativas com passkey e com código por email (aviso de que protege menos, «Enviar outro código», «Escolher outra opção»); caminho de recuperação escrito; `FieldError` + `aria-invalid` em todos os passos |
| Perfil — segundo fator | OK | Estado; gerar novos códigos com palavra-passe (`FieldError` + `aria-invalid`) |
| Utilizadores — repor segundo fator | OK | Só Super Admin, nunca a própria conta; `confirmDanger` com nome e email |
| Perfil — nome / password / passkeys | OK | Toast; sessões noutros dispositivos |
| Utilizadores — criar / editar / repor / eliminar | OK | `AdminModal`; empty/skeleton; debounce; confirma com nome. Nome, email e função com `FieldError` + `aria-invalid` + foco (`validateUserForm`); email repetido e função não permitida aparecem no campo; a lista de funções só mostra as do nível de quem atribui |
| Inscrição pública | OK | Trim/email; loading; erro com foco |
| Chat público | OK | Escape fecha o painel; submit disabled enquanto envia |
| Atletas / Sócios (`members-grid`) | OK | `EuroInput`; `AdminModal`; `AdminListBody`; email lower; Escape no drawer. Sem plano de treino: a mensalidade vem das modalidades (texto de ajuda: alterações a partir do próximo mês). Confirmação ao pausar / reativar. Inscrição com etiqueta (`aria-label` + `title`) e ações no detalhe. Importação Excel/CSV (modelo, pré-visualização, confirmação em lote). Formulário de edição com `FieldError` + `aria-invalid` + foco em nome, email, telefone, NIF, modalidades, mensalidade, n.º de sócio, plano de quota e contactos do encarregado (`validateMemberForm`); pagamento, alteração de valor e «Gerar» no detalhe também |
| Novo atleta (`NewAthleteModal`) | OK | Formulário único (também em «Converter em atleta»); `ANTI_AUTOFILL_*`; modalidades em `fieldset`/`legend` (pelo menos uma); «Taxa de inscrição» em radio com descrição (`aria-describedby`); resumo do primeiro pagamento em `aria-live`; duplicado com «Reativar este atleta» / «Criar mesmo assim» (confirmação); alvos de 44 px (`sm:pointer-fine` mais pequenos). `FieldError` + `aria-invalid` + foco em nome, email, telefone, data de entrada, modalidades, mensalidade, valor e motivo da inscrição e contactos do encarregado (`newAthleteFieldErrors`) |
| Inscritos (`/admin/inscritos`) | OK | Cartões de resumo como botões (`aria-pressed`); separadores `role="tab"`; filtros com `FieldLabel`; tabela em cartões em ecrãs pequenos; caixas de seleção com `aria-label` por atleta; ação em lote com confirmação e resultado (alterados / ignorados com motivo); exportação PDF / CSV com os filtros atuais |
| Pagamentos / cobranças | OK | `AdminModal`; `EuroInput`; FieldLabel; empty/skeleton. Alteração de valor pede motivo. `FieldError` + `aria-invalid` + foco em todos os modais: nova cobrança (sócio, valor, vencimento), editar (valor, motivo, vencimento), registar pagamento (valor), editar pagamento (valor, data), isentar (motivo), gerar quotas (período) |
| Definições de pagamentos | OK | `EuroInput`; FieldLabel; empty groups. `FieldError` + `aria-invalid` + foco: valor da inscrição, dias de vencimento e geração (1–28), dias de aviso, nome e valores do grupo de preços (`billing-settings-form.ts`) |
| Planos | OK | `EuroInput` + FieldLabel; empty/skeleton. `FieldError` + `aria-invalid` em nome, descrição, preço, dia de vencimento e ordem (`planFormErrors`) |
| Pedidos de inscrição (`/admin/enrollments`) | OK | Sem «Nova inscrição»: «Converter em atleta» abre o formulário «Novo atleta» preenchido; `AdminModal`; email normalize; empty/skeleton. «Editar contacto»: `FieldError` + `aria-invalid` em nome, email, telefone e mensagem (`enrollmentEditErrors`); erros da API sobre o email ou o telefone vão para o campo |
| Modalidades | OK | FieldLabel/errors/focus; `AdminListBody`; delete com nome. «Mostrar na página inicial» (máx. 3): `FieldError` + `aria-invalid` no formulário, alternador `HomeFeaturedToggle` (`aria-pressed`, 44 px) na lista e contador «Na página inicial: N de 3» |
| Eventos | OK | Idem CMS list |
| Notícias / posts | OK | Idem |
| FAQ | OK | Idem |
| Galeria | OK | `aria-invalid` + `FieldError` na imagem e na ordem; `galleryItemLabel` |
| Horários | OK | Modal «Novo horário» / editar; `scheduleSlotLabel`; separador «Exceções e feriados» com modal (datas, tipo, horário especial, publicado) |
| Pessoas (lutadores / coaches) | OK | Idem CMS list. «Autorização para publicação» (obrigatória para publicar); «Mostrar na página inicial» (sem limite; o carrossel mostra todos os marcados): alternador `HomeFeaturedToggle` na lista e contador por função. Grupos de caixas «Modalidades» com «Selecionar todas» e «Nenhuma» (`SelectAllNone`) |
| Patrocinadores | OK | `EuroInput` + FieldError no valor |
| Associação | OK | Idem CMS |
| Ementa da Associação (`/admin/associacao/ementa`) | OK | Módulo próprio (`association_menu`), no menu dentro de «Associação». Separadores por categoria com contagem (`role="tab"`); «Disponível» / «Esgotado» num só clique (`role="switch"` + `aria-checked`, 44 px, otimista e volta atrás se a API recusar); subir / descer com `aria-label` por prato. Modal do prato: `FieldError` + `aria-invalid` + foco em nome, categoria, preço (`EuroInput`, máx. 9999,99 €) e descrição; «Eliminar» com confirmação. «Gerir categorias»: só apaga categorias sem pratos. «QR Code para imprimir»: cartão A6 escuro e claro, botões com o nome do cartão |
| Ementa pública (`/associacao/ementa`) | OK | Sem cabeçalho nem rodapé do site; separadores fixos com a secção atual em `aria-current`; papel escuro / claro guardado no dispositivo (botão de 44 px com `aria-label`); fotografia ampliada em diálogo (Escape, foco no «Fechar» e de volta à miniatura); «Esgotado» em texto, não só cor; axe sem violações graves (E2E) |
| História | OK | `buildDeleteConfirm` no marco |
| Páginas | OK | FieldLabel; unsaved; skeleton. Páginas fixas: `FieldError` + `aria-invalid` em título, introdução e textos para motores de pesquisa (`pageContentErrors`). Páginas personalizadas: título e endereço com `FieldError` ligado por `aria-describedby`, erro dos blocos anunciado; foco no primeiro campo inválido |
| Home | OK | FieldLabel; unsaved; skeleton. Bloco «O clube»: contadores de caracteres, «Repor textos originais», pré-visualização, seletor de ícones (`radiogroup` com setas, Home e End, um só ponto de tabulação); campos em branco ou iguais ao texto original guardam-se vazios e o site mostra o texto original de cada idioma. Links dos botões: `FieldError` + `aria-invalid` (caminho do site começado por / ou endereço http(s); texto do botão secundário sem link é erro; `homeFieldErrors`), e a API recusa outros links |
| Contactos (admin) | OK | email lower; tel; FieldLabel; `aria-invalid` no mapa |
| Definições gerais | OK | FieldLabel; focus; trim / Instagram / WhatsApp. `FieldError` + `aria-invalid` em nome do clube, nome curto, email das inscrições, latitude / longitude, dias da barra da associação e número de títulos (`definicoesFieldErrors`) |
| Menu | OK | FieldLabel; empty; focus. `FieldError` + `aria-invalid` em nome, chave e «Para onde leva» (`menuFieldErrors`); erros da API sobre a chave repetida, o link ou o nível vão para o campo; dica da chave ligada por `aria-describedby` |
| Traduções | OK | filtros FieldLabel; skeleton; empty; `aria-invalid` nos campos; estado EN/ES/FR nas listas; Traduzir tudo em falta; Guardar e traduzir |
| Módulos | OK | `TableSkeleton` no load; toggle com busy |
| Assistente | OK | FieldLabel; disabled enquanto envia. Pergunta com menos de 2 ou mais de 500 caracteres: `FieldError` por baixo da caixa, `aria-invalid` e foco, sem enviar (`assistantQuestionError`); contador e dica do Enter ligados por `aria-describedby`. Documentos: `FieldError` no nome e no ficheiro. Acessos: sem campos de texto |
| Segurança | OK | Sem formulário — só ligação ao Perfil; skeleton no load de sessão |

---

## 3. Basicos gerais da app

| Critério | Estado |
| --- | --- |
| Empty states com próxima ação clara nas listas admin | OK (`AdminEmptyState` / `AdminListBody`) |
| Skeletons em vez de tabelas em branco | OK (`TableSkeleton`) |
| 404 e error amigáveis (público + admin) | OK |
| Sessão expirada → redirect para login com `?next=` e regresso após login | OK |
| Logout visível; utilizador atual + papel | OK |
| Tabelas: ordenação onde faz sentido; contagens de paginação; debounce na pesquisa | OK (Pager; debounce em utilizadores / pagamentos / members) |
| Foco de teclado visível; Escape fecha modais; foco regressa ao trigger | OK (`AdminModal` + SweetAlert2) |
| `<title>` por página admin (`Atletas \| VH Admin`) | OK (`AdminDocumentTitle`) |

### Responsivo (320 px a desktop)

| Critério | Estado |
| --- | --- |
| Sem deslocamento horizontal da página em 320–1920 e telemóvel deitado | OK (`responsive-audit.md`) |
| Tabelas admin: `ResponsiveTable` (cartões abaixo de `md`, tabela a partir de `md`; tabelas largas ao lado da barra lateral — Atletas, Sócios, Pagamentos — cartões até `xl`) | OK |
| Diálogos: folha de ecrã inteiro no telemóvel, botões em `ModalActions` sempre visíveis | OK |
| Gaveta de detalhe: `AdminDrawer` (foco preso, rodapé fixo) | OK |
| Menu do backoffice em gaveta abaixo de `lg` (`AdminMobileNav`) | OK |
| Filtros dobráveis no telemóvel (`AdminFilters`) | OK |
| Áreas de toque ≥ 44 px abaixo de 768 px; campos ≥ 16 px (sem zoom no iOS) | OK |
| Margens de segurança (`env(safe-area-inset-*)`) em barras fixas e botões flutuantes | OK |

---

## 4. Helpers partilhados

| Peça | Onde |
| --- | --- |
| `PasswordInput` | `apps/web/src/components/ui/password-input.tsx` |
| `FieldLabel` / `FieldError` / `RequiredMark` | `apps/web/src/components/ui/field.tsx` |
| `EuroInput` | `apps/web/src/components/ui/euro-input.tsx` |
| `password-ux` / `form-ux` | `apps/web/src/lib/` |
| `AdminEmptyState` / `TableSkeleton` / `AdminDocumentTitle` | `apps/web/src/components/admin/` |
| `AdminModal` / `ModalActions` / `AdminListBody` | `apps/web/src/components/admin/` |
| `ResponsiveTable` / `AdminFilters` / `AdminDrawer` / `AdminMobileNav` | `apps/web/src/components/admin/` |
| `useDialogFocus` (foco e scroll dos diálogos) | `apps/web/src/hooks/use-dialog-focus.ts` |
| `useDebouncedValue` / `useListLoading` | `apps/web/src/hooks/` |
| Reset email (Better Auth) | `apps/api/src/auth/send-reset-password-email.ts` |

---

## 5. Linguagem simples no backoffice

| Critério | Estado |
| --- | --- |
| Linguagem simples no backoffice: sem termos técnicos ou em inglês; cada campo diz o que faz e onde aparece no site | OK (`admin-plain-pt.spec.ts`) |

Evitar em labels, ajudas, placeholders, empty states, botões e erros: Hero, CTA, label/link como jargão de campo, fallback, legado, full-bleed, background-position, Badge, Footer, href, slug, e equivalentes. Os nomes dos campos no código continuam em inglês.

---

## 6. Testes mínimos esperados

- PasswordInput (toggle aria, autocomplete, caps lock no código)
- Validação de change-password / reset
- Mensagem genérica de reset + token expirado
- Foco no primeiro campo inválido / double-submit (`beginSubmit`)
- `AdminModal` (Escape + focus return)
- `ResponsiveTable` (cartões / tabela, ações, vazio, seleção, ordenação)
- `AdminMobileNav`, `AdminDrawer`, `AdminFilters` e menu móvel do site
- `AdminListBody` (skeleton / empty / children)
- `EuroInput`
- Padrões por tipo de formulário (`admin-form-patterns.spec.ts`)
- Linguagem simples no backoffice (`admin-plain-pt.spec.ts`)

Correr: `pnpm test` (web + api + database).
