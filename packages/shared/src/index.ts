export type PersonRole = "FIGHTER" | "COACH";
export type EnrollmentStatus = "NEW" | "SENT" | "FAILED" | "HANDLED";
export type UserRole = "SUPER_ADMIN" | "ADMIN" | "EDITOR" | "NONE";

export type WeekDay =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export interface CtaLink {
  label: string;
  href: string;
}

export interface EnrollmentInput {
  name: string;
  email: string;
  phone?: string;
  message?: string;
}

export {
  DEFAULT_HOME_SECTION_ORDER,
  DEFAULT_HOME_SECTION_VISIBILITY,
  HOME_SECTION_KEYS,
  moveHomeSection,
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  type HomeSectionKey,
} from "./home-sections";
export { escapeHtml, markdownToHtml } from "./markdown";
export { isSafeAbsoluteUrl, isSafeHref, isSafeRelativePath } from "./safe-href";
export {
  PRIVACY_POLICY_INTRO,
  PRIVACY_POLICY_MARKDOWN,
  PRIVACY_POLICY_SEO_DESCRIPTION,
  PRIVACY_POLICY_SEO_TITLE,
  PRIVACY_POLICY_TITLE,
} from "./privacy-policy";
export {
  PG_INT_MAX,
  SLUG_PATTERN,
  apiErrorMessage,
  formatCentsAsEuros,
  normalizeInstagram,
  normalizeWhatsapp,
  parseEurosToCents,
  parseNonNegativeInt,
  slugify,
  type ParseResult,
} from "./form-helpers";
export {
  buildPaymentReminderMessage,
  buildWhatsAppReminderUrl,
  normalizeWhatsAppDigits,
  type BillingCycle,
  type ChargeStatus,
  type MemberStatus,
  type PaymentMethod,
  type PlanKind,
  type ReminderMessageInput,
  type ReminderType,
} from "./payments";
