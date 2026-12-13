import { BadRequestException } from "@nestjs/common";
import { PublicationConsentRole } from "@vh/database";

/** Audit actions of the RGPD tools on an athlete (export, anonymisation, consent). */
export const MEMBER_GDPR_AUDIT_ACTIONS = {
  EXPORTED: "MEMBER_GDPR_EXPORT",
  ANONYMISED: "MEMBER_ANONYMISED",
  CONSENT_GRANTED: "MEMBER_PUBLICATION_CONSENT_GRANTED",
  CONSENT_REVOKED: "MEMBER_PUBLICATION_CONSENT_REVOKED",
} as const;

export const MEMBER_GDPR_MESSAGES = {
  minorNeedsGuardian:
    "O atleta é menor de idade: a autorização tem de ser dada pelo encarregado de educação.",
  consentByRequired: "Indica quem deu a autorização.",
  consentByTooLong: "O nome de quem autorizou tem no máximo 200 caracteres.",
  invalidRole: "Quem autorizou: o próprio atleta (SELF) ou o encarregado de educação (GUARDIAN).",
  confirmRequired: "Escreve o nome do atleta para confirmar a anonimização.",
  confirmMismatch: "O nome indicado não coincide com o do atleta.",
  alreadyAnonymised: "Este atleta já foi anonimizado.",
  invalidFormat: "Formato de exportação inválido (json ou csv).",
} as const;

export const ANONYMISED_NAME_PREFIX = "Atleta anonimizado";
/** Replaces free text that could hold personal data (notes, reasons, message bodies). */
export const ANONYMISED_TEXT = "(anonimizado)";

/** Display name left on an anonymised athlete: no personal data, still unique per row. */
export function anonymisedName(memberId: string): string {
  return `${ANONYMISED_NAME_PREFIX} ${memberId.slice(0, 8)}`;
}

/** Placeholder email for NOT NULL columns (reminder log): reserved, never delivered. */
export function anonymisedEmail(memberId: string): string {
  return `anonimizado-${memberId.slice(0, 8)}@anon.vh.local`;
}

/** Whole years between `birthDate` and `today` (both `YYYY-MM-DD`); null when unknown. */
export function ageOn(birthDate: string | null | undefined, today: string): number | null {
  const birth = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate ?? "");
  const now = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!birth || !now) return null;
  const [by, bm, bd] = birth.slice(1).map(Number);
  const [ty, tm, td] = now.slice(1).map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

/** Under 18 on `today`. An unknown birth date is not treated as a minor. */
export function isMinorOn(birthDate: string | null | undefined, today: string): boolean {
  const age = ageOn(birthDate, today);
  return age !== null && age < 18;
}

export type PublicationConsentInput = {
  granted: boolean;
  role?: string | null;
  by?: string | null;
};

export type PublicationConsentFields = {
  publicationConsentAt: Date | null;
  publicationConsentBy: string | null;
  publicationConsentRole: PublicationConsentRole | null;
};

/**
 * New consent columns of an athlete. A minor's consent can only come from the guardian;
 * «quem autorizou» defaults to the guardian's or the athlete's own name.
 */
export function resolvePublicationConsent(
  member: { fullName: string; birthDate: string | null; guardianName: string | null },
  input: PublicationConsentInput,
  today: string,
  now: Date = new Date(),
): PublicationConsentFields {
  if (!input.granted) {
    return { publicationConsentAt: null, publicationConsentBy: null, publicationConsentRole: null };
  }
  const minor = isMinorOn(member.birthDate, today);
  const rawRole = input.role ?? (minor ? PublicationConsentRole.GUARDIAN : PublicationConsentRole.SELF);
  if (rawRole !== PublicationConsentRole.SELF && rawRole !== PublicationConsentRole.GUARDIAN) {
    throw new BadRequestException(MEMBER_GDPR_MESSAGES.invalidRole);
  }
  if (minor && rawRole !== PublicationConsentRole.GUARDIAN) {
    throw new BadRequestException(MEMBER_GDPR_MESSAGES.minorNeedsGuardian);
  }
  const fallback = rawRole === PublicationConsentRole.GUARDIAN ? member.guardianName : member.fullName;
  const by = (input.by ?? "").trim() || (fallback ?? "").trim();
  if (!by) throw new BadRequestException(MEMBER_GDPR_MESSAGES.consentByRequired);
  if (by.length > 200) throw new BadRequestException(MEMBER_GDPR_MESSAGES.consentByTooLong);
  return { publicationConsentAt: now, publicationConsentBy: by, publicationConsentRole: rawRole };
}

/** Keys that carry a person's name in audit metadata. */
const NAME_KEYS = new Set(["fullName", "memberName"]);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Every occurrence of a name (any case) inside a text becomes «(anonimizado)». */
function withoutNames(value: string, patterns: RegExp[]): string {
  return patterns.reduce((text, re) => text.replace(re, ANONYMISED_TEXT), value);
}

/**
 * Audit metadata without the athlete's name: name keys are dropped from the audit row of
 * the athlete itself and from any object that points at the athlete (`memberId`), and every
 * occurrence of one of the names inside a text value is replaced (any case).
 */
export function scrubAuditMetadata(
  metadata: unknown,
  opts: { memberId: string; names: string[]; ownRow: boolean },
): unknown {
  const patterns = opts.names
    .map((n) => n.trim())
    .filter((n) => n.length > 0)
    // Longest first, so a full name is replaced before a shorter name inside it.
    .sort((a, b) => b.length - a.length)
    .map((n) => new RegExp(escapeRegExp(n), "giu"));
  const walk = (value: unknown, top: boolean): unknown => {
    if (typeof value === "string") return withoutNames(value, patterns);
    if (Array.isArray(value)) return value.map((v) => walk(v, false));
    if (value && typeof value === "object") {
      const obj = value as Record<string, unknown>;
      const pointsHere = obj.memberId === opts.memberId || (top && opts.ownRow);
      const out: Record<string, unknown> = {};
      for (const [key, v] of Object.entries(obj)) {
        if (pointsHere && NAME_KEYS.has(key)) continue;
        out[key] = walk(v, false);
      }
      return out;
    }
    return value;
  };
  return walk(metadata, true);
}

export type ExportFormat = "json" | "csv";

export function parseExportFormat(raw: string | undefined): ExportFormat {
  const value = (raw ?? "json").trim().toLowerCase();
  if (value === "json" || value === "csv") return value;
  throw new BadRequestException(MEMBER_GDPR_MESSAGES.invalidFormat);
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return `""`;
  const text = value instanceof Date ? value.toISOString() : String(value);
  // Neutralise spreadsheet formulas (CSV injection) and quote every cell.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * CSV of a data export: one row per value, `secção;campo;valor` (portable, opens in any
 * spreadsheet; the JSON keeps the structure). UTF-8 with BOM for Excel.
 */
export function gdprExportCsv(sections: Record<string, unknown>): string {
  const lines = [["secao", "registo", "campo", "valor"].map(csvCell).join(";")];
  const push = (section: string, index: number | "", row: Record<string, unknown>) => {
    for (const [field, value] of Object.entries(row)) {
      const cell = value !== null && typeof value === "object" && !(value instanceof Date)
        ? JSON.stringify(value)
        : value;
      lines.push([section, index, field, cell].map(csvCell).join(";"));
    }
  };
  for (const [section, value] of Object.entries(sections)) {
    if (Array.isArray(value)) {
      value.forEach((row, i) => push(section, i + 1, row as Record<string, unknown>));
    } else if (value && typeof value === "object") {
      push(section, "", value as Record<string, unknown>);
    } else {
      push(section, "", { valor: value });
    }
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}
