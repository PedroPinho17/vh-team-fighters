import {
  can,
  canAssignRole,
  canModifyUser,
  PERMISSION_GROUPS,
  roleDescription,
  roleLabel,
  type UserRole,
} from "@vh/shared";
import { isPlausibleEmail } from "@/lib/form-ux";
import { isSuperAdmin, normalizeRole, type AppRole } from "@/lib/roles";

export const USERS_ADMIN_PATH = "/admin/utilizadores";

/** Sistema > Utilizadores: SUPER_ADMIN, ADMIN and PRESIDENT. */
export function canManageUsers(role: unknown): boolean {
  return can(role, "sistema.utilizadores");
}

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  active: boolean;
  emailVerified?: boolean;
  mustChangePassword?: boolean;
  twoFactorEnabled?: boolean;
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

/** Create / edit user modal: checks before sending (the API validates again). */
export function validateUserForm(
  form: { name: string; email: string },
  mode: "create" | "edit",
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors.name = "Indica o nome.";
  if (mode === "create") {
    if (!form.email.trim()) errors.email = "Indica o email.";
    else if (!isPlausibleEmail(form.email)) errors.email = "Email inválido. Exemplo: nome@clube.pt.";
  }
  return errors;
}

export type UserRoleOption = { value: AppRole; label: string; description: string };

/** Role select in create/edit modals: only roles of the actor's level or below (canAssignRole). */
export function buildUserRoleOptions(actorRole: unknown): UserRoleOption[] {
  const order: UserRole[] = ["SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR", "NONE"];
  const values = order.filter((value) => canAssignRole(actorRole, value));
  return values.map((value) => ({
    value,
    label: roleLabel(value),
    description: roleDescription(value),
  }));
}

/** All roles for list filters (includes Presidente). */
export const USER_ROLE_FILTER_OPTIONS: ReadonlyArray<{ value: AppRole; label: string }> = (
  ["SUPER_ADMIN", "ADMIN", "PRESIDENT", "EDITOR", "NONE"] as const
).map((value) => ({ value, label: roleLabel(value) }));

/** @deprecated Use buildUserRoleOptions(actorRole) in forms. Kept for tests that need a fixed list. */
export const USER_ROLE_OPTIONS = USER_ROLE_FILTER_OPTIONS;

/** Compact Pode / Não pode summary by permission group (not every single area). */
export function permissionSummaryByGroup(role: unknown): { can: string[]; cannot: string[] } {
  const normalized = normalizeRole(role);
  const canGroups: string[] = [];
  const cannotGroups: string[] = [];
  for (const group of PERMISSION_GROUPS) {
    const allowed = group.areas.filter((area) => can(normalized, area));
    if (allowed.length === 0) {
      cannotGroups.push(group.label);
    } else if (allowed.length === group.areas.length) {
      canGroups.push(group.label);
    } else {
      canGroups.push(`${group.label} (acesso limitado)`);
    }
  }
  return { can: canGroups, cannot: cannotGroups };
}

export function formatRolePermissionBlurb(role: unknown): string {
  const { can: canList, cannot } = permissionSummaryByGroup(role);
  const parts: string[] = [];
  if (canList.length) parts.push(`Pode: ${canList.join(", ")}.`);
  if (cannot.length) parts.push(`Não pode: ${cannot.join(", ")}.`);
  return parts.join(" ");
}

export function presidentAssignBlocked(
  users: ReadonlyArray<Pick<AdminUser, "id" | "name" | "role">>,
  editingUserId?: string,
): { blocked: boolean; holderName?: string } {
  const holder = users.find((u) => normalizeRole(u.role) === "PRESIDENT");
  if (!holder) return { blocked: false };
  if (editingUserId && holder.id === editingUserId) return { blocked: false };
  return { blocked: true, holderName: holder.name };
}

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
  return active ? "Ativo" : "Desativado";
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

/**
 * Feedback after create / reset. The password is only shown when it could not be e-mailed,
 * and the API only returns it to a Super Admin: anyone else is told to ask one.
 */
export function describeCredentialsResult(
  result: Pick<UserCredentialsResponse, "temporaryPassword" | "emailed">,
  email: string,
): { ok: boolean; message: string; temporaryPassword: string | null } {
  if (result.emailed) {
    return {
      ok: true,
      message: `Palavra-passe temporária enviada por email para ${email}.`,
      temporaryPassword: null,
    };
  }
  if (!result.temporaryPassword) {
    return {
      ok: false,
      message:
        "Não foi possível enviar o email com a palavra-passe temporária. Pede a um Super Administrador para a repor.",
      temporaryPassword: null,
    };
  }
  return {
    ok: false,
    message: "Não foi possível enviar o email. Copia a palavra-passe temporária agora — não volta a ser mostrada.",
    temporaryPassword: result.temporaryPassword,
  };
}

export const PEER_LOCKED_TITLE =
  "Só um Super Administrador pode gerir utilizadores com um papel igual ou superior ao teu.";

/** Same rule as the API: only a Super Admin manages equal or higher ranks. */
export function canModifyUserAccount(actorRole: unknown, target: Pick<AdminUser, "role">): boolean {
  return canModifyUser(actorRole, target.role);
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

export function buildResetTwoFactorConfirm(user: Pick<AdminUser, "name" | "email">): string {
  return (
    `Repor o segundo fator de «${user.name}» (${user.email})?\n\n` +
    "A aplicação de autenticação e os códigos de recuperação deixam de funcionar e as sessões abertas são terminadas. " +
    "No próximo acesso com palavra-passe, o utilizador volta a configurar o segundo fator. " +
    "Confirma primeiro a identidade da pessoa (por exemplo, por telefone)."
  );
}

/** Same rule as the API: only a Super Admin, never on their own account, and only when it is set. */
export function canResetTwoFactor(
  actorRole: unknown,
  target: Pick<AdminUser, "id" | "email" | "twoFactorEnabled">,
  currentUserId: string | undefined,
): boolean {
  return (
    isSuperAdmin(actorRole) &&
    target.twoFactorEnabled === true &&
    !isSelf(target, currentUserId) &&
    !isRemovedUser(target)
  );
}
