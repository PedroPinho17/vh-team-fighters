# Checklist UX — VH Team Fighters

Critérios de formulários e basicos da app para o site público e o backoffice (`apps/web`). Copy em **pt-PT**, sem emojis, sem alterar o design visual existente.

Usar esta lista em novas features e em revisões. Estados: **OK** (cumprido).

---

## 1. Campos de password

| Critério | Estado |
| --- | --- |
| Componente partilhado `<PasswordInput>` com botão olho (mostrar/ocultar) | OK |
| `aria-label` «Mostrar palavra-passe» / «Ocultar palavra-passe», `aria-pressed`, `type="button"` | OK |
| Acessível por teclado; não perde a posição do cursor; volta a ocultar após submit | OK |
| Aviso Caps Lock («Caps Lock está ativo») via `getModifierState` | OK |
| Autocomplete correcto (`username` / `current-password` / `new-password`) | OK |
| Alterar password: actual + nova + confirmar, regras em directo (mín. 12 = Better Auth), coincidência, força, toast de sucesso | OK |
| Sessões noutros dispositivos: a API usa sempre `revokeOtherSessions: true` (perfil informa o utilizador) | OK |
| «Esqueci-me da palavra-passe»: pedido + página de token + reset, rate limit, mensagem genérica | OK |

Páginas: `/admin/login`, `/admin/forgot-password`, `/admin/reset-password`, `/admin/change-password`, `/admin/perfil`. Repor password de utilizador (Super Admin) continua a gerar password temporária por email (fluxo administrativo, não o self-service).

---

## 2. Formulários (checklist por campo / formulário)

| Critério | Notas |
| --- | --- |
| `Label` ligado ao input (`htmlFor` / `id`) | Usar `FieldLabel` |
| Marcador de obrigatório (`*` + texto para leitores de ecrã) | `FieldLabel required` |
| `type` / `inputMode` / `autoComplete` correctos (email, tel, NIF numérico, date) | Por campo |
| Enter submete; botão com loading e `disabled` (anti double-submit) | `useAdminSave` / `busy` |
| Erros de validação da API em pt-PT ao nível do campo; foco no primeiro inválido; `aria-invalid` + `aria-describedby` | `FieldError` + `focusFirstInvalidField` |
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
| Alterar password obrigatória | OK | Regras em directo + força |
| Perfil — nome / password / passkeys | OK | Toast; sessões noutros dispositivos |
| Utilizadores — criar / editar / repor / eliminar | OK | `AdminModal`; empty/skeleton; debounce; confirma com nome |
| Inscrição pública | OK | Trim/email; loading; erro com foco |
| Chat público | OK | Escape fecha o painel; submit disabled enquanto envia |
| Atletas / Sócios (`members-grid`) | OK | `EuroInput`; `AdminModal`; `AdminListBody`; email lower; Escape no drawer |
| Pagamentos / cobranças | OK | `AdminModal`; `EuroInput`; FieldLabel; empty/skeleton |
| Definições de pagamentos | OK | `EuroInput`; FieldLabel; empty groups |
| Planos | OK | `EuroInput` + FieldLabel em todos os campos; empty/skeleton |
| Enrollments | OK | `AdminModal`; email normalize; empty/skeleton |
| Modalidades | OK | FieldLabel/errors/focus; `AdminListBody`; delete com nome |
| Eventos | OK | Idem CMS list |
| Notícias / posts | OK | Idem |
| FAQ | OK | Idem |
| Galeria | OK | Idem + `galleryItemLabel` |
| Horários | OK | Idem + `scheduleSlotLabel` |
| Pessoas (lutadores / coaches) | OK | Idem |
| Patrocinadores | OK | `EuroInput` + FieldError no valor |
| Associação | OK | Idem CMS |
| História | OK | `buildDeleteConfirm` no marco |
| Páginas | OK | FieldLabel; unsaved; skeleton |
| Home | OK | FieldLabel; unsaved; skeleton |
| Contactos (admin) | OK | email lower; tel; FieldLabel |
| Definições gerais | OK | FieldLabel; focus; trim / Instagram / WhatsApp |
| Menu | OK | FieldLabel; empty; focus |
| Traduções | OK | filtros FieldLabel; skeleton; empty |
| Módulos | OK | `TableSkeleton` no load; toggle com busy |
| Assistente | OK | FieldLabel; disabled enquanto envia |
| Segurança | OK | Sem formulário — só ligação ao Perfil; skeleton no load de sessão |

---

## 3. Basicos gerais da app

| Critério | Estado |
| --- | --- |
| Empty states com próxima acção clara nas listas admin | OK (`AdminEmptyState` / `AdminListBody`) |
| Skeletons em vez de tabelas em branco | OK (`TableSkeleton`) |
| 404 e error amigáveis (público + admin) | OK |
| Sessão expirada → redirect para login com `?next=` e regresso após login | OK |
| Logout visível; utilizador actual + papel | OK |
| Tabelas: ordenação onde faz sentido; contagens de paginação; debounce na pesquisa | OK (Pager; debounce em utilizadores / pagamentos / members) |
| Foco de teclado visível; Escape fecha modais; foco regressa ao trigger | OK (`AdminModal` + SweetAlert2) |
| `<title>` por página admin (`Atletas \| VH Admin`) | OK (`AdminDocumentTitle`) |

---

## 4. Helpers partilhados

| Peça | Onde |
| --- | --- |
| `PasswordInput` | `apps/web/src/components/ui/password-input.tsx` |
| `FieldLabel` / `FieldError` / `RequiredMark` | `apps/web/src/components/ui/field.tsx` |
| `EuroInput` | `apps/web/src/components/ui/euro-input.tsx` |
| `password-ux` / `form-ux` | `apps/web/src/lib/` |
| `AdminEmptyState` / `TableSkeleton` / `AdminDocumentTitle` | `apps/web/src/components/admin/` |
| `AdminModal` / `AdminListBody` | `apps/web/src/components/admin/` |
| `useDebouncedValue` / `useListLoading` | `apps/web/src/hooks/` |
| Reset email (Better Auth) | `apps/api/src/auth/send-reset-password-email.ts` |

---

## 5. Testes mínimos esperados

- PasswordInput (toggle aria, autocomplete, caps lock no código)
- Validação de change-password / reset
- Mensagem genérica de reset + token expirado
- Foco no primeiro campo inválido / double-submit (`beginSubmit`)
- `AdminModal` (Escape + focus return)
- `AdminListBody` (skeleton / empty / children)
- `EuroInput`
- Padrões por tipo de formulário (`admin-form-patterns.spec.ts`)

Correr: `pnpm test` (web + api + database).
