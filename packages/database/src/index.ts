import "reflect-metadata";

export * from "./enums";
export * from "./entities";
export type { OpeningHourEntry } from "./entities/contact-settings.entity";
export { createTypeOrmOptions, poolSizeFromEnv, resolveDatabaseUrl } from "./typeorm.config";
export { PrismaCompatibleNamingStrategy } from "./naming-strategy";
export { normalizeDatabaseUrl } from "./utils";
export {
  galleryAlbumKey,
  galleryAlbumSlug,
  groupLegacyAlbums,
  uniqueGalleryAlbumSlug,
} from "./gallery-album-slug";
export { CREDENTIAL_PROVIDER_ID, credentialAccountFields } from "./credential-account";
export { RolesAndModuleFlags1764900000000 } from "./migrations/1764900000000-RolesAndModuleFlags";
export { CmsAssociationSponsors1765000000000 } from "./migrations/1765000000000-CmsAssociationSponsors";
export { MembersPaymentsCharges1765100000000 } from "./migrations/1765100000000-MembersPaymentsCharges";
export { MemberModalitiesAndFicha1765200000000 } from "./migrations/1765200000000-MemberModalitiesAndFicha";
export { TranslationCache1765300000000 } from "./migrations/1765300000000-TranslationCache";
export { ClubHistory1765400000000 } from "./migrations/1765400000000-ClubHistory";
export { HomeSections1765500000000 } from "./migrations/1765500000000-HomeSections";
export { ContentTranslations1765600000000 } from "./migrations/1765600000000-ContentTranslations";
export { ContentTranslationUpdatedByFk1765700000000 } from "./migrations/1765700000000-ContentTranslationUpdatedByFk";
export { PaymentChargeMemberFk1765800000000 } from "./migrations/1765800000000-PaymentChargeMemberFk";
export { TrainingSlotModalityCanonical1765900000000 } from "./migrations/1765900000000-TrainingSlotModalityCanonical";
export { HeroImagePosition1766000000000 } from "./migrations/1766000000000-HeroImagePosition";
export { UserActive1766100000000 } from "./migrations/1766100000000-UserActive";
export { NavItem1766200000000 } from "./migrations/1766200000000-NavItem";
export { NavItemManualLabels1766300000000 } from "./migrations/1766300000000-NavItemManualLabels";
export { SmartBilling1766400000000 } from "./migrations/1766400000000-SmartBilling";
export { HeroImageMode1766500000000 } from "./migrations/1766500000000-HeroImageMode";
export { RegistrationWaiverAndMonthlyFee1766600000000 } from "./migrations/1766600000000-RegistrationWaiverAndMonthlyFee";
export { Notifications1766700000000 } from "./migrations/1766700000000-Notifications";
export { SlugRedirects1766800000000 } from "./migrations/1766800000000-SlugRedirects";
export { PlansModuleFlag1766900000000 } from "./migrations/1766900000000-PlansModuleFlag";
export { PaymentReceiptsModuleFlag1768400000000 } from "./migrations/1768400000000-PaymentReceiptsModuleFlag";
export { AssociationMenu1771000000000 } from "./migrations/1771000000000-AssociationMenu";
export { HeaderBrandWordmark1768500000000 } from "./migrations/1768500000000-HeaderBrandWordmark";
export { AssociationCoordinates1768600000000 } from "./migrations/1768600000000-AssociationCoordinates";
export { HomeClubPillars1768700000000 } from "./migrations/1768700000000-HomeClubPillars";
export { PersonCareer1768800000000 } from "./migrations/1768800000000-PersonCareer";
export { AssociationLogo1768900000000 } from "./migrations/1768900000000-AssociationLogo";
export { FightersHeaderTitles1769000000000 } from "./migrations/1769000000000-FightersHeaderTitles";
export { SmtpSettings1769100000000 } from "./migrations/1769100000000-SmtpSettings";
export { HistoryFounderPerson1769200000000 } from "./migrations/1769200000000-HistoryFounderPerson";
export { DynamicSiteLimits1769300000000 } from "./migrations/1769300000000-DynamicSiteLimits";
export { GalleryAlbums1769400000000 } from "./migrations/1769400000000-GalleryAlbums";
export { PersonMilestoneOrder1769500000000 } from "./migrations/1769500000000-PersonMilestoneOrder";
export {
  AssistantSqlViews1769600000000,
  ASSISTANT_ADMIN_VIEW_SQL,
  ASSISTANT_EDITOR_VIEWS,
  ASSISTANT_PUBLIC_VIEW_SQL,
  ASSISTANT_ROLES,
  ASSISTANT_SCOPES,
  ASSISTANT_SENSITIVE_COLUMNS,
} from "./migrations/1769600000000-AssistantSqlViews";
export { AssistantDocuments1769700000000 } from "./migrations/1769700000000-AssistantDocuments";
export {
  AssistantSqlPersonalDataViews1769800000000,
  ASSISTANT_ADMIN_VIEW_SQL_CURRENT,
  ASSISTANT_PII_ROLE,
  ASSISTANT_PII_VIEWS,
  ASSISTANT_SENSITIVE_COLUMNS_CURRENT,
  type AssistantPiiViewDef,
} from "./migrations/1769800000000-AssistantSqlPersonalDataViews";
export { TwoFactor1769900000000 } from "./migrations/1769900000000-TwoFactor";
export { PublicationConsent1770000000000 } from "./migrations/1770000000000-PublicationConsent";
export { MemberLeftAt1770100000000 } from "./migrations/1770100000000-MemberLeftAt";
export { TwoFactorEmailCode1770200000000 } from "./migrations/1770200000000-TwoFactorEmailCode";
export { PublicPush1770300000000 } from "./migrations/1770300000000-PublicPush";
export { GalleryVideo1770400000000 } from "./migrations/1770400000000-GalleryVideo";
export { EmailTemplates1767000000000 } from "./migrations/1767000000000-EmailTemplates";
export {
  normalizePersonNameForMatch,
  pickUniqueNormalizedMatch,
} from "./normalize-person-name";
export { PushSubscription1767100000000 } from "./migrations/1767100000000-PushSubscription";
export { DEFAULT_NAV_SEED, type NavSeedRow } from "./nav-seed";
export { PresidentRole1767700000000 } from "./migrations/1767700000000-PresidentRole";
export { PresidentUnique1767710000000 } from "./migrations/1767710000000-PresidentUnique";
export { ScheduleException1767800000000 } from "./migrations/1767800000000-ScheduleException";
export { CustomPage1767900000000 } from "./migrations/1767900000000-CustomPage";
