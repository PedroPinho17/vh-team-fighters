import type { PublicModules } from "@/lib/modules";
import { isBackofficeRole } from "@/lib/roles";

export const ASSISTANT_PATH = "/admin/assistente";

/**
 * The floating shortcut to the admin assistant: SUPER_ADMIN, ADMIN and EDITOR, with the
 * «admin_assistant» module on, and never on the assistant page itself.
 */
export function showAssistantShortcut(opts: {
  role: unknown;
  modules: Pick<PublicModules, "admin_assistant">;
  pathname: string | null | undefined;
}): boolean {
  if (!isBackofficeRole(opts.role) || !opts.modules.admin_assistant) return false;
  const path = opts.pathname ?? "";
  return !(path === ASSISTANT_PATH || path.startsWith(`${ASSISTANT_PATH}/`));
}
