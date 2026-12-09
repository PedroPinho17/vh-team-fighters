/** sessionStorage drafts for admin create/edit modals (survives refresh / brief tab hops). */

const PREFIX = "vh-admin-draft:";

export type AdminDraftId = string | "new";

export function adminDraftKey(screen: string, id: AdminDraftId): string {
  return `${PREFIX}${screen}:${id}`;
}

export function readAdminFormDraft<T>(screen: string, id: AdminDraftId): T | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(adminDraftKey(screen, id));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeAdminFormDraft(screen: string, id: AdminDraftId, value: unknown): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(adminDraftKey(screen, id), JSON.stringify(value));
  } catch {
    // Quota / private mode — ignore; in-memory form still works.
  }
}

export function clearAdminFormDraft(screen: string, id: AdminDraftId): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(adminDraftKey(screen, id));
  } catch {
    // ignore
  }
}
