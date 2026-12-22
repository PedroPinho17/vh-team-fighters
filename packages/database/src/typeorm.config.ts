import type { DataSourceOptions } from "typeorm";
import { entities } from "./entities";
import { InitialSchema1764750000000 } from "./migrations/1764750000000-InitialSchema";
import { CredentialAccountIdIsUserId1764800000000 } from "./migrations/1764800000000-CredentialAccountIdIsUserId";
import { RolesAndModuleFlags1764900000000 } from "./migrations/1764900000000-RolesAndModuleFlags";
import { CmsAssociationSponsors1765000000000 } from "./migrations/1765000000000-CmsAssociationSponsors";
import { MembersPaymentsCharges1765100000000 } from "./migrations/1765100000000-MembersPaymentsCharges";
import { MemberModalitiesAndFicha1765200000000 } from "./migrations/1765200000000-MemberModalitiesAndFicha";
import { TranslationCache1765300000000 } from "./migrations/1765300000000-TranslationCache";
import { ClubHistory1765400000000 } from "./migrations/1765400000000-ClubHistory";
import { HomeSections1765500000000 } from "./migrations/1765500000000-HomeSections";
import { ContentTranslations1765600000000 } from "./migrations/1765600000000-ContentTranslations";
import { ContentTranslationUpdatedByFk1765700000000 } from "./migrations/1765700000000-ContentTranslationUpdatedByFk";
import { PaymentChargeMemberFk1765800000000 } from "./migrations/1765800000000-PaymentChargeMemberFk";
import { TrainingSlotModalityCanonical1765900000000 } from "./migrations/1765900000000-TrainingSlotModalityCanonical";
import { HeroImagePosition1766000000000 } from "./migrations/1766000000000-HeroImagePosition";
import { UserActive1766100000000 } from "./migrations/1766100000000-UserActive";
import { NavItem1766200000000 } from "./migrations/1766200000000-NavItem";
import { NavItemManualLabels1766300000000 } from "./migrations/1766300000000-NavItemManualLabels";
import { SmartBilling1766400000000 } from "./migrations/1766400000000-SmartBilling";
import { HeroImageMode1766500000000 } from "./migrations/1766500000000-HeroImageMode";
import { RegistrationWaiverAndMonthlyFee1766600000000 } from "./migrations/1766600000000-RegistrationWaiverAndMonthlyFee";
import { Notifications1766700000000 } from "./migrations/1766700000000-Notifications";
import { SlugRedirects1766800000000 } from "./migrations/1766800000000-SlugRedirects";
import { PlansModuleFlag1766900000000 } from "./migrations/1766900000000-PlansModuleFlag";
import { EmailTemplates1767000000000 } from "./migrations/1767000000000-EmailTemplates";
import { PushSubscription1767100000000 } from "./migrations/1767100000000-PushSubscription";
import { HomeFeaturedModalities1767200000000 } from "./migrations/1767200000000-HomeFeaturedModalities";
import { HomeFeaturedPeople1767300000000 } from "./migrations/1767300000000-HomeFeaturedPeople";
import { PersonModalities1767400000000 } from "./migrations/1767400000000-PersonModalities";
import { TrainingSlotModalities1767500000000 } from "./migrations/1767500000000-TrainingSlotModalities";
import { EmailLayoutAppearance1767600000000 } from "./migrations/1767600000000-EmailLayoutAppearance";
import { PresidentRole1767700000000 } from "./migrations/1767700000000-PresidentRole";
import { PresidentUnique1767710000000 } from "./migrations/1767710000000-PresidentUnique";
import { ScheduleException1767800000000 } from "./migrations/1767800000000-ScheduleException";
import { CustomPage1767900000000 } from "./migrations/1767900000000-CustomPage";
import { Graduations1768000000000 } from "./migrations/1768000000000-Graduations";
import { AssociationPostCategoryVarchar1768100000000 } from "./migrations/1768100000000-AssociationPostCategoryVarchar";
import { AthleteWelcomeEmail1768200000000 } from "./migrations/1768200000000-AthleteWelcomeEmail";
import { BillingRules1768300000000 } from "./migrations/1768300000000-BillingRules";
import { PaymentReceiptsModuleFlag1768400000000 } from "./migrations/1768400000000-PaymentReceiptsModuleFlag";
import { HeaderBrandWordmark1768500000000 } from "./migrations/1768500000000-HeaderBrandWordmark";
import { AssociationCoordinates1768600000000 } from "./migrations/1768600000000-AssociationCoordinates";
import { HomeClubPillars1768700000000 } from "./migrations/1768700000000-HomeClubPillars";
import { PersonCareer1768800000000 } from "./migrations/1768800000000-PersonCareer";
import { AssociationLogo1768900000000 } from "./migrations/1768900000000-AssociationLogo";
import { FightersHeaderTitles1769000000000 } from "./migrations/1769000000000-FightersHeaderTitles";
import { SmtpSettings1769100000000 } from "./migrations/1769100000000-SmtpSettings";
import { HistoryFounderPerson1769200000000 } from "./migrations/1769200000000-HistoryFounderPerson";
import { DynamicSiteLimits1769300000000 } from "./migrations/1769300000000-DynamicSiteLimits";
import { GalleryAlbums1769400000000 } from "./migrations/1769400000000-GalleryAlbums";
import { PersonMilestoneOrder1769500000000 } from "./migrations/1769500000000-PersonMilestoneOrder";
import { AssistantSqlViews1769600000000 } from "./migrations/1769600000000-AssistantSqlViews";
import { AssistantDocuments1769700000000 } from "./migrations/1769700000000-AssistantDocuments";
import { AssistantSqlPersonalDataViews1769800000000 } from "./migrations/1769800000000-AssistantSqlPersonalDataViews";
import { TwoFactor1769900000000 } from "./migrations/1769900000000-TwoFactor";
import { PublicationConsent1770000000000 } from "./migrations/1770000000000-PublicationConsent";
import { MemberLeftAt1770100000000 } from "./migrations/1770100000000-MemberLeftAt";
import { TwoFactorEmailCode1770200000000 } from "./migrations/1770200000000-TwoFactorEmailCode";
import { PublicPush1770300000000 } from "./migrations/1770300000000-PublicPush";
import { GalleryVideo1770400000000 } from "./migrations/1770400000000-GalleryVideo";
import { LoginImage1770500000000 } from "./migrations/1770500000000-LoginImage";
import { GalleryAlbumCover1770600000000 } from "./migrations/1770600000000-GalleryAlbumCover";
import { GalleryAlbumCategory1770700000000 } from "./migrations/1770700000000-GalleryAlbumCategory";
import { ModalityCategory1770800000000 } from "./migrations/1770800000000-ModalityCategory";
import { HistoryLeadership1770900000000 } from "./migrations/1770900000000-HistoryLeadership";
import { AssociationMenu1771000000000 } from "./migrations/1771000000000-AssociationMenu";
import { BillingReminderSendTime1771100000000 } from "./migrations/1771100000000-BillingReminderSendTime";
import { PrismaCompatibleNamingStrategy } from "./naming-strategy";
import { normalizeDatabaseUrl } from "./utils";

const DEV_DATABASE_URL = "postgresql://vh:vhsecret@127.0.0.1:5435/vh_team";

/**
 * Resolve DATABASE_URL. In production a missing value is a hard error —
 * never fall back to local development credentials.
 */
export function resolveDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (raw) return normalizeDatabaseUrl(raw);
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL é obrigatório em produção.");
  }
  return DEV_DATABASE_URL;
}

/** Parse a positive integer pool size from env, falling back to `fallback`. */
export function poolSizeFromEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function createTypeOrmOptions(
  overrides: Partial<DataSourceOptions> = {},
): DataSourceOptions {
  const isProd = process.env.NODE_ENV === "production";
  const base: DataSourceOptions = {
    type: "postgres",
    url: resolveDatabaseUrl(),
    entities: [...entities],
    migrations: [
      InitialSchema1764750000000,
      CredentialAccountIdIsUserId1764800000000,
      RolesAndModuleFlags1764900000000,
      CmsAssociationSponsors1765000000000,
      MembersPaymentsCharges1765100000000,
      MemberModalitiesAndFicha1765200000000,
      TranslationCache1765300000000,
      ClubHistory1765400000000,
      HomeSections1765500000000,
      ContentTranslations1765600000000,
      ContentTranslationUpdatedByFk1765700000000,
      PaymentChargeMemberFk1765800000000,
      TrainingSlotModalityCanonical1765900000000,
      HeroImagePosition1766000000000,
      UserActive1766100000000,
      NavItem1766200000000,
      NavItemManualLabels1766300000000,
      SmartBilling1766400000000,
      HeroImageMode1766500000000,
      RegistrationWaiverAndMonthlyFee1766600000000,
      Notifications1766700000000,
      SlugRedirects1766800000000,
      PlansModuleFlag1766900000000,
      EmailTemplates1767000000000,
      PushSubscription1767100000000,
      HomeFeaturedModalities1767200000000,
      HomeFeaturedPeople1767300000000,
      PersonModalities1767400000000,
      TrainingSlotModalities1767500000000,
      EmailLayoutAppearance1767600000000,
      PresidentRole1767700000000,
      PresidentUnique1767710000000,
      ScheduleException1767800000000,
      CustomPage1767900000000,
      Graduations1768000000000,
      AssociationPostCategoryVarchar1768100000000,
      AthleteWelcomeEmail1768200000000,
      BillingRules1768300000000,
      PaymentReceiptsModuleFlag1768400000000,
      HeaderBrandWordmark1768500000000,
      AssociationCoordinates1768600000000,
      HomeClubPillars1768700000000,
      PersonCareer1768800000000,
      AssociationLogo1768900000000,
      FightersHeaderTitles1769000000000,
      SmtpSettings1769100000000,
      HistoryFounderPerson1769200000000,
      DynamicSiteLimits1769300000000,
      GalleryAlbums1769400000000,
      PersonMilestoneOrder1769500000000,
      AssistantSqlViews1769600000000,
      AssistantDocuments1769700000000,
      AssistantSqlPersonalDataViews1769800000000,
      TwoFactor1769900000000,
      PublicationConsent1770000000000,
      MemberLeftAt1770100000000,
      TwoFactorEmailCode1770200000000,
      PublicPush1770300000000,
      GalleryVideo1770400000000,
      LoginImage1770500000000,
      GalleryAlbumCover1770600000000,
      GalleryAlbumCategory1770700000000,
      ModalityCategory1770800000000,
      HistoryLeadership1770900000000,
      AssociationMenu1771000000000,
      BillingReminderSendTime1771100000000,
    ],
    synchronize: false,
    namingStrategy: new PrismaCompatibleNamingStrategy(),
    extra: { max: poolSizeFromEnv("DATABASE_POOL_MAX", 10) },
    logging: isProd ? ["error"] : ["error", "warn"],
  };
  return { ...base, ...overrides } as DataSourceOptions;
}
