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
export {
  HERO_IMAGE_POSITION_KEYWORDS,
  isHeroImagePosition,
  isHeroImagePositionPercentToken,
  isPercentHeroImagePosition,
  normalizeHeroImagePosition,
  type HeroImagePositionKeyword,
} from "./hero-image-position";
export {
  DEFAULT_HERO_IMAGE_MODE,
  HERO_IMAGE_MODES,
  isHeroImageMode,
  normalizeHeroImageMode,
  type HeroImageMode,
} from "./hero-image-mode";
export { escapeHtml, markdownToHtml } from "./markdown";
export { plural, pluralWord } from "./plural";
export {
  NOTIFICATION_TEMPLATES,
  NOTIFICATION_VARIABLES,
  PER_ATHLETE_VARIABLES,
  notificationTemplate,
  perAthleteVariablesIn,
  periodLabelPt,
  periodsLabelPt,
  renderNotificationTemplate,
  templateVariables,
  toE164,
  unknownVariablesIn,
  waMeLink,
  waMeShareLink,
  type NotificationTemplate,
  type NotificationTemplateKey,
  type NotificationVariableKey,
  type NotificationVariables,
} from "./notifications";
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
  type ChargeKind,
  type ChargeStatus,
  type MemberStatus,
  type PaymentMethod,
  type PlanKind,
  type ReminderMessageInput,
  type ReminderType,
} from "./payments";
export {
  calculateMonthlyFeeCents,
  distinctActiveGroups,
  type MonthlyFeeResult,
  type PriceGroupInput,
} from "./pricing";
export {
  CONTENT_ENTITY_TYPES,
  HISTORY_PAGE_KEY,
  LIST_FIELDS,
  LONG_TEXT_FIELDS,
  PUBLIC_LOCALES_NON_PT,
  TRANSLATABLE_FIELDS,
  TRANSLATION_AREAS,
  TRANSLATION_SOURCES,
  TRANSLATION_STATUSES,
  areaOfEntityType,
  isKnownEntityType,
  isKnownField,
  isKnownLocale,
  isListField,
  isTranslationArea,
  isTranslationStatus,
  joinListValue,
  normalizeSourceText,
  pageEntityRef,
  ptFieldText,
  splitListValue,
  translatableEntityTypes,
  translationStatus,
  type ContentEntityType,
  type NonPtLocale,
  type TranslationArea,
  type TranslationSource,
  type TranslationStatus,
} from "./translatable-fields";
