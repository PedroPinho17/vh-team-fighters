"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { normalizeRole, roleLabel, type AppRole } from "@/lib/roles";
import {
  USERS_PAGE_SIZE,
  USER_ROLE_OPTIONS,
  buildDeleteUserConfirm,
  buildResetPasswordConfirm,
  buildToggleActiveConfirm,
  buildUsersQuery,
  canManageUsers,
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldLabel } from "@/components/ui/field";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { normalizeTextInput } from "@/lib/form-ux";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

type UserForm = { name: string; email: string; role: AppRole; active: boolean };

const EMPTY_FORM: UserForm = { name: "", email: "", role: "EDITOR", active: true };

type Editing = { mode: "create" } | { mode: "edit"; user: AdminUser };

const dateFormat = new Intl.DateTimeFormat("pt-PT", { dateStyle: "short", timeStyle: "short" });

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

export default function AdminUtilizadoresPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const currentUserId = session?.user?.id;
  const allowed = canManageUsers(role);
  const toast = useAdminToast();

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

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setData(
        await adminFetch<AdminUserList>(
          `/api/admin/users?${buildUsersQuery({ q, page, role: roleFilter || undefined })}`,
        ),
      );
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Não foi possível carregar os utilizadores.");
    } finally {
      setLoading(false);
    }
  }, [q, page, roleFilter]);

  useEffect(() => {
    if (!isPending && session && !allowed) router.replace("/admin");
  }, [isPending, session, allowed, router]);

  useEffect(() => {
    setPage(1);
    setQ(debouncedSearch.trim());
  }, [debouncedSearch]);

  useEffect(() => {
    if (session && allowed) {
      void load().finally(() => setInitialLoad(false));
    }
  }, [session, allowed, load]);

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError("");
    setEditing({ mode: "create" });
  }

  function openEdit(user: AdminUser) {
    setForm({ name: user.name, email: user.email, role: normalizeRole(user.role), active: user.active });
    setFormError("");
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
    } else {
      toast.showSuccess(info.message, { link: false });
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || !editing) return;
    setBusy(true);
    setFormError("");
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
        toast.showSuccess("Utilizador actualizado.", { link: false });
      }
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Não foi possível guardar o utilizador.");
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
      toast.showSuccess(next ? "Conta activada." : "Conta desactivada.", { link: false });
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
    return <p className="text-muted">A redireccionar...</p>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl tracking-wide md:text-6xl">Utilizadores</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Contas do backoffice e respectivos papéis. Apenas Super Admin. As passwords temporárias
            são enviadas por email; se o envio não estiver configurado, são mostradas uma única vez.
          </p>
        </div>
        <Button type="button" onClick={openCreate}>
          Novo utilizador
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[14rem] flex-1">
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
        <div className="w-48">
          <Label htmlFor="users-role">Papel</Label>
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
            {USER_ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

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
        <div className="overflow-x-auto rounded-lg border border-line bg-panel text-cream">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-panel-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Nome</th>
                <th className="px-3 py-2">Email</th>
                <th className="px-3 py-2">Papel</th>
                <th className="px-3 py-2">Estado</th>
                <th className="px-3 py-2">Criado em</th>
                <th className="px-3 py-2 text-right">Acções</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((user) => {
                const self = isSelf(user, currentUserId);
                const removed = isRemovedUser(user);
                return (
                  <tr key={user.id} className="border-t border-line transition-colors hover:bg-row-hover">
                    <td className="px-3 py-3 font-medium">
                      {user.name}
                      {self ? <span className="ml-2 text-xs text-muted">(tu)</span> : null}
                    </td>
                    <td className="px-3 py-3">{user.email}</td>
                    <td className="px-3 py-3">{roleLabel(user.role)}</td>
                    <td className="px-3 py-3">
                      <span className={user.active ? "text-emerald-300" : "text-muted"}>
                        {userStatusLabel(user.active)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{formatDate(user.createdAt)}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="outline" disabled={busy || removed} onClick={() => openEdit(user)}>
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy || removed || (self && user.active)}
                          title={self && user.active ? "Não podes desactivar a tua própria conta." : undefined}
                          onClick={() => toggleActive(user)}
                        >
                          {toggleActiveLabel(user.active)}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy || removed}
                          onClick={() => resetPassword(user)}
                        >
                          Repor password
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busy || self}
                          title={self ? "Não podes eliminar a tua própria conta." : undefined}
                          onClick={() => remove(user)}
                        >
                          Eliminar
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
        <Modal
          title={editing.mode === "create" ? "Novo utilizador" : "Editar utilizador"}
          error={formError}
          onClose={closeModal}
        >
          <form onSubmit={onSubmit} className="grid gap-3" noValidate>
            <FieldLabel htmlFor="user-name" required>
              Nome
            </FieldLabel>
            <Input
              id="user-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              autoComplete="name"
              required
              maxLength={120}
            />
            <FieldLabel htmlFor="user-email" required>
              Email
            </FieldLabel>
            <Input
              id="user-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              required
              maxLength={320}
              disabled={editing.mode === "edit"}
            />
            <FieldLabel htmlFor="user-role" required>
              Papel
            </FieldLabel>
            <select
              id="user-role"
              className={SELECT_CLASS}
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as AppRole }))}
            >
              {USER_ROLE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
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
                É gerada uma password temporária e o utilizador terá de a alterar no primeiro acesso.
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? "A guardar..." : editing.mode === "create" ? "Criar utilizador" : "Guardar alterações"}
              </Button>
              <Button type="button" variant="outline" onClick={closeModal} disabled={busy}>
                Cancelar
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {credentials && (
        <Modal title="Password temporária" onClose={() => setCredentials(null)}>
          <p className="text-sm text-muted">
            O email para {credentials.name} ({credentials.email}) não foi enviado. Copia esta password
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
        </Modal>
      )}

      <AdminToast toast={toast.toast} onDismiss={toast.dismiss} />
    </div>
  );
}

function Modal({
  title,
  error,
  onClose,
  children,
}: {
  title: string;
  error?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previousFocus.current?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-md border border-line bg-panel p-5 text-cream shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-3xl">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            className="text-sm text-muted hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={onClose}
          >
            Fechar
          </button>
        </div>
        {error ? (
          <p role="alert" className="mb-3 rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-300">
            {error}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}
