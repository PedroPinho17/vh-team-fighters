export enum UserRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  ADMIN = "ADMIN",
  EDITOR = "EDITOR",
  NONE = "NONE",
}

export enum PersonRole {
  FIGHTER = "FIGHTER",
  COACH = "COACH",
}

export enum WeekDay {
  MONDAY = "MONDAY",
  TUESDAY = "TUESDAY",
  WEDNESDAY = "WEDNESDAY",
  THURSDAY = "THURSDAY",
  FRIDAY = "FRIDAY",
  SATURDAY = "SATURDAY",
  SUNDAY = "SUNDAY",
}

export enum EnrollmentStatus {
  NEW = "NEW",
  SENT = "SENT",
  FAILED = "FAILED",
  HANDLED = "HANDLED",
}

/** Module flag keys used by @RequireModule and /admin/modulos. */
export const MODULE_FLAG_KEYS = [
  "payments",
  "membership",
  "email_reminders",
  "public_chat",
  "admin_assistant",
  "enrollments",
  "events",
  "news",
  "gallery",
  "faq",
  "association",
  "sponsors",
] as const;

export type ModuleFlagKey = (typeof MODULE_FLAG_KEYS)[number];

/**
 * Defaults:
 * - enabled: modules already wired in the product (enrollments, events, news, gallery)
 * - disabled: unfinished / future modules (payments, membership, email_reminders, …)
 */
export const MODULE_FLAG_DEFAULTS: Record<ModuleFlagKey, boolean> = {
  payments: false,
  membership: false,
  email_reminders: false,
  public_chat: false,
  admin_assistant: false,
  enrollments: true,
  events: true,
  news: true,
  gallery: true,
  faq: false,
  association: false,
  sponsors: false,
};
