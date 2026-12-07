import { isSuperAdmin, roleLabel, type AppRole } from "@/lib/roles";

export const USERS_ADMIN_PATH = "/admin/utilizadores";

/** Sistema > Utilizadores: Super Admin only (same rule as /admin/modulos). */
export function canManageUsers(role: unknown): boolean {
  return isSuperAdmin(role);
}

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  active: boolean;
  emailVerified?: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
  updatedAt?: string;
};

export type AdminUserList = { items: AdminUser[]; total: number; page: number; limit: number };

export type UserCredentialsResponse = {
  user: AdminUser;
  temporaryPassword?: string;
  emailed: boolean;
};

export type UserDeleteResponse = { deleted: true } | { deactivated: true; reason: string };

/** Role select, in the order shown to the Super Admin (labels come from roles.ts). */
export const USER_ROLE_OPTIONS: ReadonlyArray<{ value: AppRole; label: string }> = (
  ["SUPER_ADMIN", "ADMIN", "EDITOR", "NONE"] as const
).map((value) => ({ value, label: roleLabel(value) }));

export const USERS_PAGE_SIZE = 25;

export function buildUsersQuery(opts: { q?: string; page?: number; limit?: number; role?: string; active?: boolean }): string {
  const params = new URLSearchParams();
  if (opts.q?.trim()) params.set("q", opts.q.trim());
  if (opts.role) params.set("role", opts.role);
  if (opts.active !== undefined) params.set("active", String(opts.active));
  params.set("page", String(Math.max(1, opts.page ?? 1)));
  params.set("limit", String(opts.limit ?? USERS_PAGE_SIZE));
  return params.toString();
}

export function userStatusLabel(active: boolean): string {
  return active ? "Activo" : "Desativado";
}

/** Confirm text for the delete button: names the user and explains the deactivate-if-dependencies rule. */
export function buildDeleteUserConfirm(user: Pick<AdminUser, "name" | "email">): string {
  return (
    `Eliminar o utilizador «${user.name}» (${user.email})?\n\n` +
    "Se tiver registos associados (auditoria, traduções, pagamentos ou módulos), a conta não é apagada: " +
    "fica desativada e anonimizada, e perde o acesso. Caso contrário, é eliminada definitivamente."
  );
}

export function buildToggleActiveConfirm(user: Pick<AdminUser, "name">, nextActive: boolean): string {
  return nextActive
    ? `Activar a conta de «${user.name}»?`
    : `Desativar a conta de «${user.name}»? Perde o acesso de imediato e as sessões abertas são terminadas.`;
}

export function buildResetPasswordConfirm(user: Pick<AdminUser, "name" | "email">): string {
  return (
    `Repor a palavra-passe de «${user.name}» (${user.email})?\n\n` +
    "É gerada uma palavra-passe temporária, as sessões abertas são terminadas e o utilizador terá de a alterar no próximo acesso."
  );
}

/** Feedback after create / reset: the password is only shown when it could not be e-mailed. */
export function describeCredentialsResult(
  result: Pick<UserCredentialsResponse, "temporaryPassword" | "emailed">,
  email: string,
): { message: string; temporaryPassword: string | null } {
  if (result.emailed || !result.temporaryPassword) {
    return { message: `Palavra-passe temporária enviada por email para ${email}.`, temporaryPassword: null };
  }
  return {
    message: "Não foi possível enviar o email. Copia a palavra-passe temporária agora — não volta a ser mostrada.",
    temporaryPassword: result.temporaryPassword,
  };
}

export function describeDeleteResult(result: UserDeleteResponse): string {
  return "deactivated" in result
    ? `Utilizador desativado e anonimizado. ${result.reason}`
    : "Utilizador eliminado.";
}

/** Toggle button label for a row. */
export function toggleActiveLabel(active: boolean): string {
  return active ? "Desativar" : "Activar";
}

/** True when the row belongs to the signed-in user (cannot delete / demote / deactivate yourself). */
export function isSelf(user: Pick<AdminUser, "id">, currentUserId: string | undefined): boolean {
  return Boolean(currentUserId) && user.id === currentUserId;
}

/** Removed (anonymised) accounts are read-only. */
export function isRemovedUser(user: Pick<AdminUser, "id" | "email">): boolean {
  return user.email === `deleted-${user.id}@invalid.local`;
}
