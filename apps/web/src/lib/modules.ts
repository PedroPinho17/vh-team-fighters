import { publicGet } from "@/lib/api";

/** Module flags the public site and admin react to (see ModuleFlag / /admin/modulos). */
export type PublicModuleKey =
  | "enrollments"
  | "events"
  | "news"
  | "gallery"
  | "faq"
  | "association"
  | "association_menu"
  | "sponsors"
  | "history"
  | "payments"
  | "membership"
  | "plans"
  | "email_reminders"
  | "payment_receipts"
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
  association_menu: false,
  sponsors: false,
  history: true,
  payments: false,
  membership: false,
  plans: false,
  email_reminders: false,
  payment_receipts: true,
  admin_assistant: false,
  public_chat: false,
};

/** What «Planos» changes, in plain pt-PT (shown under its toggle in Módulos). */
export const PLANS_MODULE_DESCRIPTION =
  "Planos de treino opcionais para atletas. Ligado: cada atleta pode ter um plano, e o preço do plano substitui o das modalidades (uma mensalidade definida à mão continua a valer mais); a tabela de preços do site mostra os planos públicos. Desligado: a mensalidade vem sempre das modalidades e o site mostra os grupos de preços. Desligar não apaga planos nem atribuições.";

/** Notice in Módulos when /admin/planos sent the admin there (?aviso=planos). */
export const PLANS_REDIRECT_NOTICE =
  "A página Planos só existe com o módulo «Planos» ou o de sócios ligado. Liga «Planos» abaixo para atribuir planos a atletas.";

/** Where /admin/planos sends the admin when neither training nor quota plans are on. */
export const PLANS_REDIRECT_PATH = "/admin/modulos?aviso=planos";

/** Training plans for athletes are available: «payments» and the optional «plans» both on. */
export function trainingPlansOn(modules: Pick<PublicModules, "payments" | "plans">): boolean {
  return modules.payments && modules.plans;
}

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
  "/associacao/ementa": "association_menu",
  "/patrocinadores": "sponsors",
  "/historia": "history",
};

export function isPathEnabled(path: string, modules: PublicModules): boolean {
  // Longest matching prefix, so «/associacao/ementa/bebidas» follows the menu flag.
  let key: PublicModuleKey | undefined;
  let length = 0;
  for (const [prefix, module] of Object.entries(MODULE_PATHS)) {
    if ((path === prefix || path.startsWith(`${prefix}/`)) && prefix.length > length) {
      key = module;
      length = prefix.length;
    }
  }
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
