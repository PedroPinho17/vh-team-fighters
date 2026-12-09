import { toE164 } from "@vh/shared";

/** One person of the audience, with the contacts a notification would use. */
export type AudienceMember = {
  id: string;
  fullName: string;
  email: string | null;
  /** E.164, or null when there is no valid phone. */
  phone: string | null;
};

export type MemberContactRow = {
  id: string;
  fullName: string;
  email: string | null;
  guardianEmail: string | null;
  phone: string | null;
  guardianPhone: string | null;
};

/**
 * Contacts used for a member: own email / phone first, then the guardian's. Shared by
 * «Enviar notificação» and the payments list (so the row knows which channels can work).
 */
export function contactsOf(row: MemberContactRow): AudienceMember {
  const email = row.email?.trim() || row.guardianEmail?.trim() || null;
  const phone = toE164(row.phone) ?? toE164(row.guardianPhone);
  return { id: row.id, fullName: row.fullName, email, phone };
}
