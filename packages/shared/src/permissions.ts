type UserRole = "SUPER_ADMIN" | "ADMIN" | "PRESIDENT" | "EDITOR" | "NONE";

export const PERMISSION_AREAS = [
  "clube.painel",
  "clube.estatisticas",
  "clube.atletas",
  "clube.inscritos",
  "clube.socios",
  "clube.pagamentos",
  "clube.planos",
  "clube.pedidos_inscricao",
  "clube.assistente",
  "clube.graduacoes",
  "clube.atletas.eliminar_definitivo",
  "site.home",
  "site.historia",
  "site.paginas",
  "site.modalidades",
  "site.horarios",
  "site.people",
  "site.events",
  "site.posts",
  "site.gallery",
  "site.faq",
  "site.associacao",
  "site.patrocinadores",
  "site.contactos",
  "sistema.definicoes",
  "sistema.traducoes",
  "sistema.menu",
  "sistema.emails",
  "sistema.seguranca",
  "sistema.modulos",
  "sistema.utilizadores",
  "auditoria",
] as const;

export type PermissionArea = (typeof PERMISSION_AREAS)[number];

export type PermissionGroupKey = "club" | "site" | "system";

export type PermissionAreaMeta = {
  label: string;
  group: PermissionGroupKey;
};

export const PERMISSION_AREA_META: Record<PermissionArea, PermissionAreaMeta> = {
  "clube.painel": { label: "Painel", group: "club" },
  "clube.estatisticas": { label: "Estatísticas", group: "club" },
  "clube.atletas": { label: "Atletas", group: "club" },
  "clube.inscritos": { label: "Inscritos", group: "club" },
  "clube.socios": { label: "Sócios", group: "club" },
  "clube.pagamentos": { label: "Pagamentos", group: "club" },
  "clube.planos": { label: "Planos", group: "club" },
  "clube.pedidos_inscricao": { label: "Pedidos de inscrição", group: "club" },
  "clube.assistente": { label: "Assistente", group: "club" },
  "clube.graduacoes": { label: "Graduações", group: "club" },
  "clube.atletas.eliminar_definitivo": {
    label: "Eliminar atleta definitivamente",
    group: "club",
  },
  "site.home": { label: "Página inicial", group: "site" },
  "site.historia": { label: "História", group: "site" },
  "site.paginas": { label: "Páginas", group: "site" },
  "site.modalidades": { label: "Modalidades", group: "site" },
  "site.horarios": { label: "Horários", group: "site" },
  "site.people": { label: "Lutadores / Treinadores", group: "site" },
  "site.events": { label: "Eventos", group: "site" },
  "site.posts": { label: "Notícias", group: "site" },
  "site.gallery": { label: "Galeria", group: "site" },
  "site.faq": { label: "Perguntas frequentes", group: "site" },
  "site.associacao": { label: "Associação", group: "site" },
  "site.patrocinadores": { label: "Patrocinadores", group: "site" },
  "site.contactos": { label: "Contactos", group: "site" },
  "sistema.definicoes": { label: "Definições", group: "system" },
  "sistema.traducoes": { label: "Traduções", group: "system" },
  "sistema.menu": { label: "Menu", group: "system" },
  "sistema.emails": { label: "Emails", group: "system" },
  "sistema.seguranca": { label: "Segurança", group: "system" },
  "sistema.modulos": { label: "Módulos", group: "system" },
  "sistema.utilizadores": { label: "Utilizadores", group: "system" },
  auditoria: { label: "Auditoria", group: "system" },
};

const SITE_AREAS = PERMISSION_AREAS.filter((a): a is PermissionArea => a.startsWith("site."));

const ADMIN_AND_PRESIDENT_EXCLUDED: readonly PermissionArea[] = [
  "sistema.traducoes",
  "sistema.modulos",
  "clube.atletas.eliminar_definitivo",
];

const ALL_AREAS: readonly PermissionArea[] = [...PERMISSION_AREAS];

const areasForAdminLike: readonly PermissionArea[] = ALL_AREAS.filter(
  (a) => !ADMIN_AND_PRESIDENT_EXCLUDED.includes(a),
);

export const ROLE_PERMISSIONS: Record<UserRole, readonly PermissionArea[]> = {
  SUPER_ADMIN: ALL_AREAS,
  ADMIN: areasForAdminLike,
  PRESIDENT: areasForAdminLike,
  EDITOR: SITE_AREAS,
  NONE: [],
};

export const PERMISSION_GROUPS: ReadonlyArray<{
  key: PermissionGroupKey;
  label: string;
  areas: readonly PermissionArea[];
}> = [
  {
    key: "club",
    label: "Gestão do clube",
    areas: PERMISSION_AREAS.filter((a) => PERMISSION_AREA_META[a].group === "club"),
  },
  {
    key: "site",
    label: "Site & conteúdos",
    areas: PERMISSION_AREAS.filter((a) => PERMISSION_AREA_META[a].group === "site"),
  },
  {
    key: "system",
    label: "Sistema",
    areas: PERMISSION_AREAS.filter((a) => PERMISSION_AREA_META[a].group === "system"),
  },
];

/** Map backoffice routes to permission areas (nav gating). */
export const AREA_TO_HREF: Partial<Record<PermissionArea, string>> = {
  "clube.painel": "/admin",
  "clube.estatisticas": "/admin/estatisticas",
  "clube.atletas": "/admin/atletas",
  "clube.inscritos": "/admin/inscritos",
  "clube.socios": "/admin/socios",
  "clube.pagamentos": "/admin/pagamentos",
  "clube.planos": "/admin/planos",
  "clube.pedidos_inscricao": "/admin/enrollments",
  "clube.assistente": "/admin/assistente",
  "clube.graduacoes": "/admin/graduacoes",
  "site.home": "/admin/home",
  "site.historia": "/admin/historia",
  "site.paginas": "/admin/paginas",
  "site.modalidades": "/admin/modalidades",
  "site.horarios": "/admin/schedule",
  "site.people": "/admin/people",
  "site.events": "/admin/events",
  "site.posts": "/admin/posts",
  "site.gallery": "/admin/gallery",
  "site.faq": "/admin/faq",
  "site.associacao": "/admin/associacao",
  "site.patrocinadores": "/admin/patrocinadores",
  "site.contactos": "/admin/contact",
  "sistema.definicoes": "/admin/definicoes",
  "sistema.traducoes": "/admin/traducoes",
  "sistema.menu": "/admin/menu",
  "sistema.emails": "/admin/emails",
  "sistema.seguranca": "/admin/security",
  "sistema.modulos": "/admin/modulos",
  "sistema.utilizadores": "/admin/utilizadores",
};

export const BACKOFFICE_ROLES: readonly UserRole[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "PRESIDENT",
  "EDITOR",
];

const ROLE_RANK: Record<UserRole, number> = {
  NONE: 0,
  EDITOR: 1,
  ADMIN: 2,
  PRESIDENT: 2,
  SUPER_ADMIN: 3,
};

const KNOWN_ROLES = new Set<string>(Object.keys(ROLE_RANK));

/** Unknown / missing roles always fall back to NONE (never EDITOR). */
export function normalizeRole(role: unknown): UserRole {
  if (typeof role === "string" && KNOWN_ROLES.has(role)) {
    return role as UserRole;
  }
  return "NONE";
}

/** Hierarchy: NONE < EDITOR < ADMIN | PRESIDENT < SUPER_ADMIN. */
export function hasRoleAtLeast(role: unknown, min: UserRole): boolean {
  return ROLE_RANK[normalizeRole(role)] >= ROLE_RANK[min];
}

export function isSuperAdmin(role: unknown): boolean {
  return normalizeRole(role) === "SUPER_ADMIN";
}

/**
 * Sistema > Utilizadores: may `actorRole` edit, deactivate, delete or reset the password of
 * an account holding `targetRole`? SUPER_ADMIN may manage anyone; every other role only
 * accounts of a strictly lower rank (ADMIN and PRESIDENT share a rank, so neither can
 * touch the other, nor another ADMIN). Unknown roles rank as NONE.
 */
export function canModifyUser(actorRole: unknown, targetRole: unknown): boolean {
  if (isSuperAdmin(actorRole)) return true;
  const actor = normalizeRole(actorRole);
  if (actor === "NONE") return false;
  return ROLE_RANK[actor] > ROLE_RANK[normalizeRole(targetRole)];
}

/**
 * Sistema > Utilizadores: may `actorRole` give an account (new or existing) the function
 * `role`? Same level or below: SUPER_ADMIN may assign every role; any other role only roles
 * of the same or a lower rank, never SUPER_ADMIN. ADMIN and PRESIDENT share a rank, so each
 * may assign ADMIN, PRESIDENT, EDITOR or NONE; EDITOR only EDITOR or NONE. NONE assigns
 * nothing. Who reaches Utilizadores at all is still the `sistema.utilizadores` area.
 */
export function canAssignRole(actorRole: unknown, role: unknown): boolean {
  if (isSuperAdmin(actorRole)) return true;
  const actor = normalizeRole(actorRole);
  if (actor === "NONE") return false;
  if (typeof role !== "string" || !KNOWN_ROLES.has(role) || role === "SUPER_ADMIN") return false;
  return ROLE_RANK[role as UserRole] <= ROLE_RANK[actor];
}

/** Club management: SUPER_ADMIN, ADMIN or PRESIDENT. */
export function isAdminOrAbove(role: unknown): boolean {
  const normalized = normalizeRole(role);
  return normalized === "SUPER_ADMIN" || normalized === "ADMIN" || normalized === "PRESIDENT";
}

export function isBackofficeRole(role: unknown): boolean {
  return hasRoleAtLeast(role, "EDITOR");
}

export function can(role: unknown, area: PermissionArea): boolean {
  const allowed = ROLE_PERMISSIONS[normalizeRole(role)];
  return allowed.includes(area);
}

export function rolesWithPermission(area: PermissionArea): UserRole[] {
  return (Object.keys(ROLE_PERMISSIONS) as UserRole[]).filter((r) =>
    ROLE_PERMISSIONS[r].includes(area),
  );
}

export function roleLabel(role: unknown): string {
  switch (normalizeRole(role)) {
    case "SUPER_ADMIN":
      return "Super administrador";
    case "ADMIN":
      return "Administrador";
    case "PRESIDENT":
      return "Presidente";
    case "EDITOR":
      return "Membro";
    default:
      return "Sem acesso";
  }
}

export function roleDescription(role: unknown): string {
  switch (normalizeRole(role)) {
    case "SUPER_ADMIN":
      return "Acesso total ao backoffice, módulos e gestão de utilizadores.";
    case "ADMIN":
      return "Gestão do clube, site e sistema (exceto módulos, traduções e eliminação definitiva de atletas).";
    case "PRESIDENT":
      return "Mesmas permissões que administrador; apenas um presidente por clube.";
    case "EDITOR":
      return "Edição do site e conteúdos públicos; sem gestão do clube.";
    default:
      return "Sem acesso ao backoffice.";
  }
}

export function permissionSummary(role: unknown): { can: string[]; cannot: string[] } {
  const normalized = normalizeRole(role);
  const allowed = new Set(ROLE_PERMISSIONS[normalized]);
  const canLabels: string[] = [];
  const cannotLabels: string[] = [];
  for (const area of PERMISSION_AREAS) {
    const label = PERMISSION_AREA_META[area].label;
    if (allowed.has(area)) canLabels.push(label);
    else cannotLabels.push(label);
  }
  return { can: canLabels, cannot: cannotLabels };
}
/**
 * How a session was opened (Better Auth `session.authMethod`, stamped by the API).
 * `second-factor` = password + TOTP or backup code; `passkey` = WebAuthn sign-in.
 */
export type SessionAuthMethod = "password" | "second-factor" | "passkey";

/** Minutes an emailed second-factor code stays valid (API config and backoffice copy). */
export const TWO_FACTOR_EMAIL_CODE_MINUTES = 5;

/** Roles that must use a second factor (TOTP, email code or passkey) before using the backoffice. */
export function requiresSecondFactor(role: unknown): boolean {
  return isAdminOrAbove(role);
}

/** True when the session already used a second factor (a passkey counts as one). */
export function sessionHasSecondFactor(authMethod: unknown): boolean {
  return authMethod === "second-factor" || authMethod === "passkey";
}

/**
 * Why a backoffice session is not allowed yet, or null when it is:
 * `setup` = the account has no TOTP (set it up or sign in with a passkey);
 * `verify` = TOTP is set up but this session did not use it (sign in again).
 */
export function pendingSecondFactor(input: {
  role: unknown;
  twoFactorEnabled?: boolean | null;
  authMethod?: unknown;
}): "setup" | "verify" | null {
  if (!requiresSecondFactor(input.role) || sessionHasSecondFactor(input.authMethod)) return null;
  return input.twoFactorEnabled ? "verify" : "setup";
}
