export enum UserRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  ADMIN = "ADMIN",
  PRESIDENT = "PRESIDENT",
  EDITOR = "EDITOR",
  NONE = "NONE",
}

/** Who gave a publication consent: the person themself or their guardian. */
export enum PublicationConsentRole {
  SELF = "SELF",
  GUARDIAN = "GUARDIAN",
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

/** One-off closure or special hours covering a date range (holidays, events). */
export enum ScheduleExceptionKind {
  CLOSED = "CLOSED",
  SPECIAL_HOURS = "SPECIAL_HOURS",
}

export enum EnrollmentStatus {
  NEW = "NEW",
  SENT = "SENT",
  FAILED = "FAILED",
  HANDLED = "HANDLED",
}

export enum AssociationPostCategory {
  NOITE_TEMATICA = "NOITE_TEMATICA",
  EMENTA = "EMENTA",
  ATIVIDADE = "ATIVIDADE",
}

export enum SponsorTier {
  OURO = "OURO",
  PRATA = "PRATA",
  BRONZE = "BRONZE",
}

/** How the homepage hero image is laid out on the public site. */
export enum HeroImageMode {
  BACKGROUND = "BACKGROUND",
  FEATURE = "FEATURE",
}

/**
 * TRAINING plans are optional, behind the «plans» module (default off). With it on, an
 * athlete may have one and its price wins over the modality price groups (a fee typed by
 * hand still wins over both); public TRAINING plans are the public price list. With it
 * off, the fee comes from the modalities and the public list from the price groups; the
 * stored plans and assignments are kept.
 */
export enum PlanKind {
  TRAINING = "TRAINING",
  MEMBERSHIP = "MEMBERSHIP",
}

/**
 * Charge kinds after smart billing:
 * - REGISTRATION: one-off inscrição
 * - MONTHLY: athlete fee from modalities (replaces TRAINING on Charge)
 * - MEMBERSHIP: association quota from a Plan
 */
export enum ChargeKind {
  REGISTRATION = "REGISTRATION",
  MONTHLY = "MONTHLY",
  MEMBERSHIP = "MEMBERSHIP",
}

/** Period marker for the one-off registration charge (unique with ChargeKind.REGISTRATION). */
export const REGISTRATION_PERIOD = "INSCRICAO";

export enum BillingCycle {
  MONTHLY = "MONTHLY",
  ANNUAL = "ANNUAL",
}

export enum MemberStatus {
  ACTIVE = "ACTIVE",
  PAUSED = "PAUSED",
  LEFT = "LEFT",
}

/**
 * Why a charge is WAIVED (never set on any other status):
 * - LEGACY: athlete who joined before the app; the registration was never charged here.
 * - OTHER: exempt for another reason (the note goes in Charge.waivedReason).
 */
export enum ChargeWaiverReason {
  LEGACY = "LEGACY",
  OTHER = "OTHER",
}

export enum ChargeStatus {
  PENDING = "PENDING",
  PAID = "PAID",
  PARTIAL = "PARTIAL",
  WAIVED = "WAIVED",
}

export enum PaymentMethod {
  CASH = "CASH",
  MBWAY = "MBWAY",
  TRANSFER = "TRANSFER",
  CARD = "CARD",
  OTHER = "OTHER",
}

export enum ReminderType {
  RECEIPT = "RECEIPT",
  BEFORE_DUE = "BEFORE_DUE",
  OVERDUE = "OVERDUE",
}

export enum ReminderSendStatus {
  SENT = "SENT",
  FAILED = "FAILED",
}

export type NavLink = {
  href: string;
  label: string;
};

export const PAGE_CONTENT_KEYS = [
  "home.team",
  "home.events",
  "contactos",
  "privacidade",
  "sobre",
  "associacao",
  "patrocinadores",
  "historia",
] as const;

export type PageContentKey = (typeof PAGE_CONTENT_KEYS)[number];

/** Module flag keys used by @RequireModule and /admin/modulos. */
export const MODULE_FLAG_KEYS = [
  "payments",
  "membership",
  "plans",
  "email_reminders",
  "payment_receipts",
  "public_chat",
  "admin_assistant",
  "enrollments",
  "events",
  "news",
  "gallery",
  "faq",
  "association",
  "association_menu",
  "sponsors",
  "history",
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
  /** Optional training plans for athletes (price precedence: manual > plan > modalities). */
  plans: false,
  email_reminders: false,
  /** Non-fiscal PDF payment receipts (email attachment + admin download). */
  payment_receipts: true,
  public_chat: false,
  admin_assistant: false,
  enrollments: true,
  events: true,
  news: true,
  gallery: true,
  faq: false,
  association: false,
  /** Digital menu of the association bar (/associacao/ementa), independent of «association». */
  association_menu: false,
  sponsors: false,
  history: true,
};

/** How a notification is delivered (one choice per notification). */
export enum NotificationChannel {
  EMAIL = "EMAIL",
  WHATSAPP = "WHATSAPP",
  EMAIL_AND_WHATSAPP = "EMAIL_AND_WHATSAPP",
  /** One message for the club's WhatsApp group: no per-athlete data, no recipients. */
  WHATSAPP_GROUP = "WHATSAPP_GROUP",
}

/** Who a notification goes to; the parameters (ids, period) live in Notification.audienceParams. */
export enum NotificationAudience {
  MEMBERS = "MEMBERS",
  UNPAID = "UNPAID",
  OVERDUE = "OVERDUE",
  ACTIVE_ATHLETES = "ACTIVE_ATHLETES",
  MODALITIES = "MODALITIES",
  WHATSAPP_GROUP = "WHATSAPP_GROUP",
}

/** Delivery channel of one recipient row (a person can have one of each). */
export enum NotificationRecipientChannel {
  EMAIL = "EMAIL",
  WHATSAPP = "WHATSAPP",
  /** «Notificação na app» (Web Push) to the signed-in user whose email matches the athlete. */
  PUSH = "PUSH",
}

/**
 * EMAIL: QUEUED → SENT | FAILED (a retried FAILED can still become SENT).
 * WHATSAPP (sent by hand through wa.me): QUEUED → OPENED → MARKED_SENT (and back, to undo).
 * SKIPPED: no email / no valid phone; terminal.
 */
export enum NotificationRecipientStatus {
  QUEUED = "QUEUED",
  SENT = "SENT",
  FAILED = "FAILED",
  OPENED = "OPENED",
  MARKED_SENT = "MARKED_SENT",
  SKIPPED = "SKIPPED",
}

/**
 * Editable emails («Emails» in the backoffice). Mirrors EMAIL_TEMPLATE_KEYS in @vh/shared,
 * which holds each email's variables and default content.
 */
export enum EmailTemplateKey {
  PAYMENT_RECEIPT = "payment_receipt",
  PAYMENT_RECEIPT_GROUPED = "payment_receipt_grouped",
  PAYMENT_BEFORE_DUE = "payment_before_due",
  PAYMENT_OVERDUE = "payment_overdue",
  ENROLLMENT_RECEIVED = "enrollment_received",
  PASSWORD_RESET = "password_reset",
  ACCOUNT_CREATED = "account_created",
  ACCOUNT_PASSWORD_RESET = "account_password_reset",
  ATHLETE_WELCOME = "athlete_welcome",
  NOTIFICATION = "notification",
  TWO_FACTOR_CODE = "two_factor_code",
}

/** Emails that can be switched off (the others are needed for accounts or the club inbox). */
export const OPTIONAL_EMAIL_TEMPLATE_KEYS: readonly EmailTemplateKey[] = [
  EmailTemplateKey.PAYMENT_RECEIPT,
  EmailTemplateKey.PAYMENT_RECEIPT_GROUPED,
  EmailTemplateKey.PAYMENT_BEFORE_DUE,
  EmailTemplateKey.PAYMENT_OVERDUE,
  EmailTemplateKey.ATHLETE_WELCOME,
];
