import { publicGet } from "@/lib/api";

/** Module flags the public site and admin react to (see ModuleFlag / /admin/modulos). */
export type PublicModuleKey =
  | "enrollments"
  | "events"
  | "news"
  | "gallery"
  | "faq"
  | "association"
  | "sponsors"
  | "history"
  | "payments"
  | "membership"
  | "email_reminders"
  | "admin_assistant"
  | "public_chat";

export type PublicModules = Record<PublicModuleKey, boolean>;

/**
 * Same defaults as MODULE_FLAG_DEFAULTS in @vh/database. Used when the API cannot be
 * reached, so a transient outage does not hide sections that are switched on.
 */
export const PUBLIC_MODULE_DEFAULTS: PublicModules = {
  enrollments: true,
  events: true,
  news: true,
  gallery: true,
  faq: false,
  association: false,
  sponsors: false,
  history: true,
  payments: false,
  membership: false,
  email_reminders: false,
  admin_assistant: false,
  public_chat: false,
};

export async function getPublicModules(): Promise<PublicModules> {
  const remote = await publicGet<Partial<Record<string, boolean>>>("/api/public/modules").catch(
    () => null,
  );
  const merged = { ...PUBLIC_MODULE_DEFAULTS };
  if (remote) {
    for (const key of Object.keys(merged) as PublicModuleKey[]) {
      if (typeof remote[key] === "boolean") merged[key] = remote[key] as boolean;
    }
  }
  return merged;
}

/** Nav / sitemap paths that belong to a module. */
export const MODULE_PATHS: Record<string, PublicModuleKey> = {
  "/eventos": "events",
  "/noticias": "news",
  "/galeria": "gallery",
  "/associacao": "association",
  "/patrocinadores": "sponsors",
  "/historia": "history",
};

export function isPathEnabled(path: string, modules: PublicModules): boolean {
  const key = MODULE_PATHS[path];
  return key ? modules[key] : true;
}

/** Browser event fired by /admin/modulos after a flag is saved (detail: key + enabled). */
export const MODULES_CHANGED_EVENT = "vh:modules-changed";

export type ModulesChangedDetail = { key: string; enabled: boolean };

export function notifyModulesChanged(detail: ModulesChangedDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ModulesChangedDetail>(MODULES_CHANGED_EVENT, { detail }));
}

export function billingModulesEnabled(modules: PublicModules): boolean {
  return modules.payments || modules.membership;
}
