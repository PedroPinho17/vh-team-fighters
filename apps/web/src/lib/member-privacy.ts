import { formatDate } from "@vh/shared";

export type ConsentRole = "SELF" | "GUARDIAN";

export type MemberPrivacyInfo = {
  id: string;
  fullName: string;
  status: string;
  birthDate?: string | null;
  guardianName?: string | null;
  publicationConsentAt?: string | null;
  publicationConsentBy?: string | null;
  publicationConsentRole?: ConsentRole | null;
  anonymisedAt?: string | null;
};

/** Under 18 on `today` (`YYYY-MM-DD`); an unknown birth date is not a minor (same rule as the API). */
export function isMinorOn(birthDate: string | null | undefined, today: string): boolean {
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate ?? "");
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!b || !t) return false;
  let age = Number(t[1]) - Number(b[1]);
  if (Number(t[2]) < Number(b[2]) || (t[2] === b[2] && Number(t[3]) < Number(b[3]))) age -= 1;
  return age < 18;
}

export function defaultConsentRole(member: MemberPrivacyInfo, today: string): ConsentRole {
  return isMinorOn(member.birthDate, today) ? "GUARDIAN" : "SELF";
}

export function defaultConsentBy(member: MemberPrivacyInfo, role: ConsentRole): string {
  return (role === "GUARDIAN" ? member.guardianName : member.fullName)?.trim() ?? "";
}

export const CONSENT_ROLE_LABEL: Record<ConsentRole, string> = {
  SELF: "o próprio atleta",
  GUARDIAN: "o encarregado de educação",
};

/** One line for the «Privacidade» tab: who consented and when, or why nothing is public. */
export function consentSummary(member: MemberPrivacyInfo): string {
  if (!member.publicationConsentAt) {
    return "Sem autorização registada: as graduações deste atleta não aparecem no site.";
  }
  const when = formatDate(member.publicationConsentAt);
  const role = member.publicationConsentRole ? ` (${CONSENT_ROLE_LABEL[member.publicationConsentRole]})` : "";
  const who = member.publicationConsentBy ? ` por ${member.publicationConsentBy}${role}` : "";
  return `Autorização registada a ${when}${who}.`;
}

export function gdprExportPath(id: string, format: "json" | "csv"): string {
  return `/api/admin/members/${encodeURIComponent(id)}/gdpr-export?format=${format}`;
}
