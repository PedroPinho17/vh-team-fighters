export type PersonRole = "FIGHTER" | "COACH";
export type EnrollmentStatus = "NEW" | "SENT" | "FAILED" | "HANDLED";
export type UserRole = "SUPER_ADMIN" | "ADMIN" | "PRESIDENT" | "EDITOR" | "NONE";

export type WeekDay =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export type ScheduleExceptionKind = "CLOSED" | "SPECIAL_HOURS";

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
  DEFAULT_BRAND_CONFIG,
  getBrandConfig,
  resolveBrandConfig,
  type BrandConfig,
} from "./brand";
export {
  DEFAULT_HOME_SECTION_ORDER,
  DEFAULT_HOME_SECTION_VISIBILITY,
  HOME_FEATURED_MAX,
  HOME_SECTION_KEYS,
  homeFeaturedLimitMessage,
  moveHomeSection,
  pickHomeFeatured,
  pickHomePeople,
  type HomeFeaturedKind,
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  type HomeSectionKey,
} from "./home-sections";
export {
  SITE_LIMIT_DEFAULTS,
  resolveSiteLimit,
  resolveEnrollmentNotifyEmail,
  emailDomainForLog,
  resolveAppShortName,
  APP_SHORT_NAME_FALLBACK,
  type SiteLimitKey,
} from "./site-limits";
export { lisbonTodayYmd, splitEventsByDate } from "./upcoming-events";
export {
  CLUB_HEADING_MAX,
  CLUB_LINK_LABEL_MAX,
  CLUB_PILLAR_COUNT,
  CLUB_PILLAR_ICONS,
  CLUB_PILLAR_TEXT_MAX,
  CLUB_PILLAR_TITLE_MAX,
  DEFAULT_CLUB_PILLAR_ICONS,
  isClubPillarIcon,
  resolveClubPillarIcon,
  type ClubPillarIcon,
} from "./club-pillars";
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
export { CSV_FORMULA_PREFIX, csvSafeCell, type CsvSafeCellOptions } from "./csv";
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
  CUSTOM_PAGE_BLOCK_FIELD_MAX,
  CUSTOM_PAGE_BLOCK_FIELD_PATTERN,
  CUSTOM_PAGE_BLOCK_LIMIT,
  CUSTOM_PAGE_STATUSES,
  PAGE_BLOCK_TYPES,
  RESERVED_CUSTOM_PAGE_SLUGS,
  applyCustomPageBlockTranslation,
  extractCustomPageBlockFields,
  isCustomPageBlockFieldKey,
  isCustomPageStatus,
  isSafeImageUrl,
  isValidCustomPageSlug,
  normalizePageBlocks,
  shortBlockToken,
  validatePageBlocks,
  type BlockValidationIssue,
  type CalloutBlock,
  type CustomPageBlockFieldSlot,
  type CustomPageStatus,
  type FaqBlock,
  type FaqBlockItem,
  type GalleryBlock,
  type GalleryBlockItem,
  type HeadingBlock,
  type ImageBlock,
  type PageBlock,
  type PageBlockType,
  type ReservedCustomPageSlug,
  type SplitBlock,
  type StatsBlock,
  type StatsBlockItem,
  type TextBlock,
} from "./custom-pages";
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
  APP_LANGS,
  FORMAT_BCP47,
  FORMAT_CURRENCY,
  FORMAT_LOCALE,
  FORMAT_TIME_ZONE,
  formatCentsInput,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatList,
  formatMonth,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatTime,
  formatWeekday,
  getFormat,
  resolveAppLang,
  toValidDate,
  zonedDateParts,
  type AppLang,
  type FormatLocaleOptions,
  type Formatters,
} from "./format";
export {
  MAX_CHARGE_AMOUNT_CENTS,
  buildCombinedPaymentReminderMessage,
  buildPaymentReminderMessage,
  buildWhatsAppReminderUrl,
  normalizeWhatsAppDigits,
  type BillingCycle,
  type ChargeKind,
  type ChargeStatus,
  type MemberStatus,
  type PaymentMethod,
  type PlanKind,
  type PaymentReminderLine,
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
  isCustomPageLongTextField,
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
export {
  INVALID_NIF_MESSAGE,
  digitsOnlyNif,
  isValidPtNif,
  normalizePtNif,
} from "./pt-nif";
export {
  INVALID_PHONE_MESSAGE,
  isValidPhone,
  isValidPtNationalDigits,
  normalizePhone,
  stripPhoneDecoration,
} from "./pt-phone";
export {
  AREA_TO_HREF,
  BACKOFFICE_ROLES,
  PERMISSION_AREAS,
  PERMISSION_AREA_META,
  PERMISSION_GROUPS,
  ROLE_PERMISSIONS,
  can,
  canAssignRole,
  canModifyUser,
  hasRoleAtLeast,
  isAdminOrAbove,
  isBackofficeRole,
  isSuperAdmin,
  pendingSecondFactor,
  requiresSecondFactor,
  sessionHasSecondFactor,
  normalizeRole,
  permissionSummary,
  roleDescription,
  roleLabel,
  rolesWithPermission,
  type PermissionArea,
  type PermissionAreaMeta,
  type PermissionGroupKey,
  type SessionAuthMethod,
  TWO_FACTOR_EMAIL_CODE_MINUTES,
} from "./permissions";
export {
  DEFAULT_BELT_PRESET,
  GRADUATION_CANDIDATE_OUTCOMES,
  GRADUATION_SESSION_STATUSES,
  HEX_COLOR_PATTERN,
  isGraduationCandidateOutcome,
  isGraduationSessionStatus,
  isHexColor,
  nextRankId,
  type GraduationCandidateOutcome,
  type GraduationSessionStatus,
} from "./graduations";
export {
  DEFAULT_CLUB_NAME,
  DEFAULT_EMAIL_LAYOUT,
  DEFAULT_EMAIL_PRIMARY_COLOR,
  DEFAULT_EMAIL_SIGNATURE,
  EMAIL_BLOCK_LABEL,
  EMAIL_LIMITS,
  EMAIL_MIN_CONTRAST,
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TEMPLATE_GROUPS,
  EMAIL_TEMPLATE_KEYS,
  contrastWithWhite,
  defaultEmailContent,
  emailSampleVariables,
  emailTemplateDefinition,
  emailVariablesIn,
  formatContrast,
  isEmailTemplateKey,
  isSafeEmailLink,
  linkVariableName,
  parseInline,
  sanitizeEmailHtml,
  validateEmailLayout,
  validateEmailTemplate,
  type EmailBlock,
  type EmailBlockType,
  type EmailLayoutAlign,
  type EmailLayoutInput,
  type EmailLayoutLogoSize,
  type EmailLayoutTextAlign,
  type EmailLayoutTheme,
  type EmailTemplateContent,
  type EmailTemplateDefinition,
  type EmailTemplateGroup,
  type EmailTemplateKey,
  type EmailValidation,
  type EmailVariable,
  type InlineNode,
} from "./email-templates";

export {
  GALLERY_ALBUM_CATEGORIES,
  GALLERY_ALBUM_CATEGORY_LABELS,
  isGalleryAlbumCategory,
  type GalleryAlbumCategory,
} from "./gallery-albums";
export {
  MODALITY_CATEGORIES,
  MODALITY_CATEGORY_LABELS,
  isModalityCategory,
  type ModalityCategory,
} from "./modality-categories";
