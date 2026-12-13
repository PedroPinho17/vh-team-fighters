"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { normalizeRole, roleLabel, type AppRole } from "@/lib/roles";
import {
  USERS_PAGE_SIZE,
  USER_ROLE_FILTER_OPTIONS,
  buildDeleteUserConfirm,
  buildUserRoleOptions,
  validateUserForm,
  formatRolePermissionBlurb,
  presidentAssignBlocked,
  buildResetPasswordConfirm,
  buildResetTwoFactorConfirm,
  canResetTwoFactor,
  buildToggleActiveConfirm,
  buildUsersQuery,
  canManageUsers,
  canModifyUserAccount,
  PEER_LOCKED_TITLE,
  describeCredentialsResult,
  describeDeleteResult,
  isRemovedUser,
  isSelf,
  toggleActiveLabel,
  userStatusLabel,
  type AdminUser,
  type AdminUserList,
  type UserCredentialsResponse,
  type UserDeleteResponse,
} from "@/lib/admin-users";
import { AdminToast, useAdminToast } from "@/components/admin/admin-toast";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { Pager } from "@/components/admin/pager";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { routeApiErrors, useFieldErrors, type ApiFieldRule } from "@/hooks/use-field-errors";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { normalizeTextInput } from "@/lib/form-ux";
import { formatDateTime } from "@/lib/format";
import { RolePermissionsMatrix } from "@/components/admin/role-permissions-matrix";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

type UserForm = { name: string; email: string; role: AppRole; active: boolean };

const EMPTY_FORM: UserForm = { name: "", email: "", role: "EDITOR", active: true };

/** API messages shown under a field (the rest stay at the top of the modal). */
const USER_API_FIELDS: readonly ApiFieldRule[] = [
  ["email", /email/i],
  ["role", /função|papel|presidente/i],
  ["name", /nome/i],
];

type Editing = { mode: "create" } | { mode: "edit"; user: AdminUser };

export default function AdminUtilizadoresPage() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const currentUserId = session?.user?.id;
  const allowed = canManageUsers(role);
  const roleOptions = useMemo(() => buildUserRoleOptions(role), [role]);
  const toast = useAdminToast();
  const fieldErrors = useFieldErrors("user");
  const formRef = useRef<HTMLFormElement>(null);

  const [data, setData] = useState<AdminUserList>({ items: [], total: 0, page: 1, limit: USERS_PAGE_SIZE });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [initialLoad, setInitialLoad] = useState(true);

  const [editing, setEditing] = useState<Editing | null>(null);
  const [form, setForm] = useState<UserForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<{ name: string; email: string; password: string } | null>(null);
  const [presidentHolder, setPresidentHolder] = useState<Pick<AdminUser, "id" | "name" | "role"> | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [list, presidents] = await Promise.all([
        adminFetch<AdminUserList>(
          `/api/admin/users?${buildUsersQuery({ q, page, role: roleFilter || undefined })}`,
        ),
        adminFetch<AdminUserList>(
          `/api/admin/users?${buildUsersQuery({ role: "PRESIDENT", limit: 1, page: 1 })}`,
        ),
      ]);
      setData(list);
      setPresidentHolder(presidents.items[0] ?? null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Não foi possível carregar os utilizadores.");
    } finally {
      setLoading(false);
    }
  }, [q, page, roleFilter]);

  useEffect(() => {
    setPage(1);
    setQ(debouncedSearch.trim());
  }, [debouncedSearch]);

  useEffect(() => {
    if (userId && allowed) {
      void load().finally(() => setInitialLoad(false));
    }
  }, [userId, allowed, load]);

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError("");
    fieldErrors.reset();
    setEditing({ mode: "create" });
  }

  function openEdit(user: AdminUser) {
    setForm({ name: user.name, email: user.email, role: normalizeRole(user.role), active: user.active });
    setFormError("");
    fieldErrors.reset();
    setEditing({ mode: "edit", user });
  }

  function closeModal() {
    if (busy) return;
    setEditing(null);
  }

  function showCredentials(result: UserCredentialsResponse) {
    const info = describeCredentialsResult(result, result.user.email);
    if (info.temporaryPassword) {
      setCredentials({ name: result.user.name, email: result.user.email, password: info.temporaryPassword });
      toast.showError(info.message);
    } else if (!info.ok) {
      toast.showError(info.message);
    } else {
      toast.showSuccess(info.message, { link: false });
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || !editing) return;
    setFormError("");
    if (fieldErrors.show(validateUserForm(form, editing.mode), formRef.current)) return;
    setBusy(true);
    try {
      if (editing.mode === "create") {
        const result = await adminFetch<UserCredentialsResponse>("/api/admin/users", {
          method: "POST",
          body: JSON.stringify({
            name: normalizeTextInput(form.name),
            email: normalizeTextInput(form.email, "email"),
            role: form.role,
          }),
        });
        setEditing(null);
        showCredentials(result);
        setPage(1);
      } else {
        await adminFetch<AdminUser>(`/api/admin/users/${editing.user.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name: form.name.trim(), role: form.role, active: form.active }),
        });
        setEditing(null);
        toast.showSuccess("Utilizador atualizado.", { link: false });
      }
      await load();
    } catch (err) {
      const routed = routeApiErrors(err, USER_API_FIELDS, "Não foi possível guardar o utilizador.");
      fieldErrors.show(routed.fields, formRef.current);
      setFormError(routed.form);
    } finally {
      setBusy(false);
    }
  }

  async function runRowAction(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      toast.showError(err instanceof Error ? err.message : null);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(user: AdminUser) {
    const next = !user.active;
    if (!(await confirm({ text: buildToggleActiveConfirm(user, next) }))) return;
    void runRowAction(async () => {
      await adminFetch<AdminUser>(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: next }),
      });
      toast.showSuccess(next ? "Conta activada." : "Conta desativada.", { link: false });
    });
  }

  async function resetPassword(user: AdminUser) {
    if (!(await confirm({ text: buildResetPasswordConfirm(user) }))) return;
    void runRowAction(async () => {
      showCredentials(
        await adminFetch<UserCredentialsResponse>(`/api/admin/users/${user.id}/reset-password`, {
          method: "POST",
        }),
      );
    });
  }

  async function resetTwoFactor(user: AdminUser) {
    if (!(await confirmDanger({ text: buildResetTwoFactorConfirm(user) }))) return;
    void runRowAction(async () => {
      await adminFetch(`/api/admin/users/${user.id}/two-factor/reset`, { method: "POST" });
      toast.showSuccess("Segundo fator reposto. O utilizador volta a configurá-lo no próximo acesso.", {
        link: false,
      });
    });
  }

  async function remove(user: AdminUser) {
    if (!(await confirmDanger({ text: buildDeleteUserConfirm(user) }))) return;
    void runRowAction(async () => {
      const result = await adminFetch<UserDeleteResponse>(`/api/admin/users/${user.id}`, {
        method: "DELETE",
      });
      toast.showSuccess(describeDeleteResult(result), { link: false });
    });
  }

  if (isPending || !session) {
    return <p className="text-muted">A carregar...</p>;
  }
  if (!allowed) {
    return null;
  }

  const presidentUsers = presidentHolder ? [presidentHolder, ...data.items] : data.items;
  const presidentBlock = presidentAssignBlocked(
    presidentUsers,
    editing?.mode === "edit" ? editing.user.id : undefined,
  );
  const roleBlurb = formatRolePermissionBlurb(form.role);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl tracking-wide sm:text-5xl md:text-6xl">Utilizadores</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Contas do backoffice e respetivas funções. As palavras-passe temporárias são enviadas por
            email; se o envio não estiver configurado, são mostradas uma única vez.
          </p>
        </div>
        <Button type="button" onClick={openCreate}>
          Novo utilizador
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full flex-1 sm:min-w-[14rem]">
          <Label htmlFor="users-search">Pesquisar</Label>
          <Input
            id="users-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Nome ou email"
            autoComplete="off"
          />
        </div>
        <div className="w-full sm:w-48">
          <Label htmlFor="users-role">Função</Label>
          <select
            id="users-role"
            className={SELECT_CLASS}
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
          >
            <option value="">Todos</option>
            {USER_ROLE_FILTER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <details className="rounded-lg border border-line bg-panel p-4">
        <summary className="cursor-pointer text-sm font-semibold text-cream">Permissões por função</summary>
        <p className="mt-3 text-sm text-muted">
          Referência só de leitura das áreas do backoffice por função (Super administrador, Administrador,
          Presidente e Membro).
        </p>
        <div className="mt-4">
          <RolePermissionsMatrix />
        </div>
      </details>

      {loadError ? (
        <div role="alert" className="rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-4 text-sm text-red-200">
          <p>Não foi possível carregar os utilizadores: {loadError}</p>
          <Button type="button" className="mt-3" onClick={() => void load()} disabled={loading}>
            {loading ? "A carregar..." : "Tentar novamente"}
          </Button>
        </div>
      ) : null}

      {initialLoad || (loading && !data.items.length) ? (
        <TableSkeleton rows={6} cols={5} />
      ) : !data.items.length ? (
        <AdminEmptyState
          title={q || roleFilter ? "Sem resultados" : "Ainda sem utilizadores"}
          description={
            q || roleFilter
              ? "Ajusta a pesquisa ou o filtro de papel."
              : "Cria a primeira conta do backoffice."
          }
          actionLabel={q || roleFilter ? undefined : "Novo utilizador"}
          onAction={q || roleFilter ? undefined : openCreate}
        />
      ) : (
        <ResponsiveTable
          label="Utilizadores"
          rows={data.items}
          rowKey={(user) => user.id}
          minTableWidth={760}
          columns={[
            {
              key: "name",
              header: "Nome",
              card: "title",
              className: "font-medium",
              cell: (user) => (
                <>
                  {user.name}
                  {isSelf(user, currentUserId) ? <span className="ml-2 text-xs font-normal text-muted">(tu)</span> : null}
                </>
              ),
            },
            { key: "email", header: "Email", cell: (user) => user.email },
            { key: "role", header: "Função", cell: (user) => roleLabel(user.role) },
            {
              key: "state",
              header: "Estado",
              card: "badge",
              cell: (user) => (
                <span className={user.active ? "text-emerald-300" : "text-muted"}>{userStatusLabel(user.active)}</span>
              ),
            },
            {
              key: "created",
              header: "Criado em",
              className: "whitespace-nowrap text-muted",
              cell: (user) => formatDateTime(user.createdAt),
            },
          ]}
          actions={(user) => {
            const self = isSelf(user, currentUserId);
            const removed = isRemovedUser(user);
            // Same rule as the API: only a Super Admin manages equal or higher ranks.
            const locked = !canModifyUserAccount(role, user);
            const lockedTitle = locked ? PEER_LOCKED_TITLE : undefined;
            return (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || removed || locked}
                  title={lockedTitle}
                  onClick={() => openEdit(user)}
                >
                  Editar
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || removed || locked || (self && user.active)}
                  title={self && user.active ? "Não podes desativar a tua própria conta." : lockedTitle}
                  onClick={() => toggleActive(user)}
                >
                  {toggleActiveLabel(user.active)}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || removed || locked}
                  title={lockedTitle}
                  onClick={() => resetPassword(user)}
                >
                  Repor palavra-passe
                </Button>
                {canResetTwoFactor(role, user, currentUserId) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => resetTwoFactor(user)}
                  >
                    Repor segundo fator
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy || self || locked}
                  title={self ? "Não podes eliminar a tua própria conta." : lockedTitle}
                  onClick={() => remove(user)}
                >
                  Eliminar
                </Button>
              </>
            );
          }}
        />
      )}

      <Pager
        page={data.page}
        limit={data.limit}
        total={data.total}
        shown={data.items.length}
        busy={loading}
        onPageChange={setPage}
      />

      {editing && (
        <AdminModal
          title={editing.mode === "create" ? "Novo utilizador" : "Editar utilizador"}
          error={formError}
          onClose={closeModal}
          size="lg"
        >
          <form ref={formRef} onSubmit={onSubmit} className="grid gap-3" noValidate>
            <FieldLabel htmlFor="user-name" required>
              Nome
            </FieldLabel>
            <Input
              id="user-name"
              value={form.name}
              onChange={(e) => {
                fieldErrors.clear("name");
                setForm((f) => ({ ...f, name: e.target.value }));
              }}
              autoComplete="name"
              required
              maxLength={120}
              {...fieldErrors.field("name")}
            />
            <FieldError id={fieldErrors.errorId("name")}>{fieldErrors.errors.name}</FieldError>
            <FieldLabel htmlFor="user-email" required>
              Email
            </FieldLabel>
            <Input
              id="user-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => {
                fieldErrors.clear("email");
                setForm((f) => ({ ...f, email: e.target.value }));
              }}
              required
              maxLength={320}
              disabled={editing.mode === "edit"}
              {...fieldErrors.field("email")}
            />
            <FieldError id={fieldErrors.errorId("email")}>{fieldErrors.errors.email}</FieldError>
            <FieldLabel htmlFor="user-role" required>
              Função
            </FieldLabel>
            <select
              id="user-role"
              className={SELECT_CLASS}
              value={form.role}
              onChange={(e) => {
                fieldErrors.clear("role");
                setForm((f) => ({ ...f, role: e.target.value as AppRole }));
              }}
              {...fieldErrors.field(
                "role",
                presidentBlock.blocked && "user-role-president-hint",
                "user-role-summary",
              )}
            >
              {roleOptions.map((o) => {
                const disabledPresident =
                  o.value === "PRESIDENT" && presidentBlock.blocked;
                return (
                  <option
                    key={o.value}
                    value={o.value}
                    title={o.description}
                    disabled={disabledPresident}
                  >
                    {o.label}
                  </option>
                );
              })}
            </select>
            <FieldError id={fieldErrors.errorId("role")}>{fieldErrors.errors.role}</FieldError>
            {presidentBlock.blocked ? (
              <p className="text-xs text-muted" id="user-role-president-hint">
                Já existe um Presidente: {presidentBlock.holderName}
              </p>
            ) : null}
            <p className="text-xs text-muted" id="user-role-summary">
              {roleBlurb}
            </p>
            {editing.mode === "edit" && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.active}
                  disabled={isSelf(editing.user, currentUserId)}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                />
                Conta activa
              </label>
            )}
            {editing.mode === "create" && (
              <p className="text-xs text-muted">
                É gerada uma palavra-passe temporária e o utilizador terá de a alterar no primeiro acesso.
              </p>
            )}
            <ModalActions>
              <Button type="submit" disabled={busy}>
                {busy ? "A guardar..." : editing.mode === "create" ? "Criar utilizador" : "Guardar alterações"}
              </Button>
              <Button type="button" variant="outline" onClick={closeModal} disabled={busy}>
                Cancelar
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {credentials && (
        <AdminModal title="Palavra-passe temporária" onClose={() => setCredentials(null)} size="md">
          <p className="text-sm text-muted">
            O email para {credentials.name} ({credentials.email}) não foi enviado. Copia esta palavra-passe
            e entrega-a em mão — <strong className="text-cream">não volta a ser mostrada</strong>.
          </p>
          <p
            className="mt-4 select-all break-all rounded-md border border-line-strong bg-field px-3 py-3 font-mono text-lg tracking-wider"
            data-testid="temporary-password"
          >
            {credentials.password}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void navigator.clipboard?.writeText(credentials.password)}
            >
              Copiar
            </Button>
            <Button type="button" onClick={() => setCredentials(null)}>
              Já guardei
            </Button>
          </div>
        </AdminModal>
      )}

      <AdminToast toast={toast.toast} onDismiss={toast.dismiss} />
    </div>
  );
}
