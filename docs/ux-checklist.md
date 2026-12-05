# Checklist UX — VH Team Fighters

Critérios de formulários e basicos da app para o site público e o backoffice (`apps/web`). Copy em **pt-PT**, sem emojis, sem alterar o design visual existente.

Usar esta lista em novas features e em revisões. Estados: **OK** (cumprido), **Parcial** (melhorias pontuais), **Pendente** (ainda por aplicar de forma uniforme).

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
| `Label` ligado ao input (`htmlFor` / `id`) | Obrigatório |
| Marcador de obrigatório (`*` + texto para leitores de ecrã) | Usar `FieldLabel` |
| `type` / `inputMode` / `autoComplete` correctos (email, tel, NIF numérico, date) | Por campo |
| Enter submete; botão com loading e `disabled` (anti double-submit) | Obrigatório |
| Erros de validação da API em pt-PT ao nível do campo; foco no primeiro inválido; `aria-invalid` + `aria-describedby` | Usar `FieldError` + `focusFirstInvalidField` |
| Valores preservados em erro | Preferir estado controlado |
| Aviso de alterações por guardar em edições admin | `useUnsavedChangesWarning` / `useDirtyState` |
| Acções destrutivas: confirmação com o nome do item | `confirm` / `confirmDanger` |
| Dinheiro: aceitar `35,00` e `35.00`; formatar EUR (`EuroInput` / `eurosInputToCents`) | OK nos fluxos de billing / planos |
| Trim de texto; email em minúsculas | `normalizeTextInput` |

### Estado por página / formulário

| Página / formulário | Estado | Notas |
| --- | --- | --- |
| Login (`/admin/login`) | OK | PasswordInput, forgot link, double-submit, `next` após sessão |
| Esqueci-me (`/admin/forgot-password`) | OK | Mensagem genérica |
| Reset (`/admin/reset-password`) | OK | Token inválido/expirado |
| Alterar password obrigatória | OK | Regras em directo + força |
| Perfil — nome / password / passkeys | OK | Toast; sessões noutros dispositivos |
| Utilizadores — criar / editar | OK | Trim/email; modal Escape + foco; empty/skeleton; pesquisa com debounce |
| Utilizadores — repor / eliminar / activar | OK | Confirmação com nome |
| Inscrição pública | OK | Trim/email; loading; erro com foco |
| Atletas / Sócios (`members-grid`) | Parcial | Dinheiro e confirms OK; skeletons/empty uneven |
| Pagamentos / cobranças | Parcial | Dinheiro + debounce no picker; empty/skeleton uneven |
| Planos | Parcial | `EuroInput`; labels/required a melhorar nos restantes campos |
| Definições / contactos / associação / etc. | Parcial | Unsaved warning em várias; aplicar `FieldLabel`/`FieldError` quando se tocar no formulário |
| Modalidades, eventos, posts, galeria, FAQ, história, pessoas, patrocinadores, páginas, menu, horários, home | Parcial | Dirty warning OK na maioria; checklist de a11y de campos a ir fechando |
| Traduções / módulos / segurança / assistente | Parcial | Sem alteração de lógica nesta tarefa |

---

## 3. Basicos gerais da app

| Critério | Estado |
| --- | --- |
| Empty states com próxima acção clara nas listas admin | Parcial (ex.: Utilizadores OK; outras listas a alinhar) |
| Skeletons em vez de tabelas em branco | Parcial (`TableSkeleton`; aplicar nas restantes listas) |
| 404 e error amigáveis (público + admin) | OK |
| Sessão expirada → redirect para login com `?next=` e regresso após login | OK (middleware + `safeAdminNext`) |
| Logout visível; utilizador actual + papel | OK (layout admin) |
| Tabelas: ordenação onde faz sentido; contagens de paginação; debounce na pesquisa | Parcial (Pager partilhado; debounce em utilizadores / pagamentos) |
| Foco de teclado visível; Escape fecha modais; foco regressa ao trigger | Parcial (SweetAlert2 + modal utilizadores; outros modais a rever) |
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
| `useDebouncedValue` | `apps/web/src/hooks/use-debounced-value.ts` |
| Reset email (Better Auth) | `apps/api/src/auth/send-reset-password-email.ts` |

---

## 5. Testes mínimos esperados

- PasswordInput (toggle aria, autocomplete, caps lock no código)
- Validação de change-password / reset
- Mensagem genérica de reset + token expirado
- Foco no primeiro campo inválido
- Guarda de double-submit (`beginSubmit`)

Correr: `pnpm test` (web + api + database).
