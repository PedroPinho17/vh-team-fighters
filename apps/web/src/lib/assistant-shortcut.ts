import { can } from "@vh/shared";
import type { PublicModules } from "@/lib/modules";

export const ASSISTANT_PATH = "/admin/assistente";

/**
 * Floating shortcut to the admin assistant: roles with clube.assistente and the module on,
 * never on the assistant page itself.
 */
export function showAssistantShortcut(opts: {
  role: unknown;
  modules: Pick<PublicModules, "admin_assistant">;
  pathname: string | null | undefined;
}): boolean {
  if (!can(opts.role, "clube.assistente") || !opts.modules.admin_assistant) return false;
  const path = opts.pathname ?? "";
  return !(path === ASSISTANT_PATH || path.startsWith(`${ASSISTANT_PATH}/`));
}
