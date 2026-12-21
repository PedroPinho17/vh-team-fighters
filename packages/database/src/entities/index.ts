export { User } from "./user.entity";
export { Session } from "./session.entity";
export { Account } from "./account.entity";
export { Verification } from "./verification.entity";
export { Passkey } from "./passkey.entity";
export { TwoFactor } from "./two-factor.entity";
export { SiteHome } from "./site-home.entity";
export { Person } from "./person.entity";
export { PersonMilestone } from "./person-milestone.entity";
export { PersonCredential } from "./person-credential.entity";
export { PersonModality } from "./person-modality.entity";
export { TrainingSlot } from "./training-slot.entity";
export { TrainingSlotModality } from "./training-slot-modality.entity";
export { ScheduleException } from "./schedule-exception.entity";
export { Event } from "./event.entity";
export { Post } from "./post.entity";
export { GalleryItem } from "./gallery-item.entity";
export { GalleryAlbum } from "./gallery-album.entity";
export { ContactSettings } from "./contact-settings.entity";
export type { OpeningHourEntry } from "./contact-settings.entity";
export { Enrollment } from "./enrollment.entity";
export { ModuleFlag } from "./module-flag.entity";
export { AssistantSqlScopeView } from "./assistant-sql-scope-view.entity";
export {
  AssistantDocument,
  ASSISTANT_DOCUMENT_VISIBILITIES,
  type AssistantDocumentVisibility,
} from "./assistant-document.entity";
export { AssistantDocumentPage } from "./assistant-document-page.entity";
export { SiteSettings } from "./site-settings.entity";
export { PageContent } from "./page-content.entity";
export { Modality } from "./modality.entity";
export { FaqItem } from "./faq-item.entity";
export { AssociationPost } from "./association-post.entity";
export { AssociationMenuCategory } from "./association-menu-category.entity";
export { AssociationMenuItem } from "./association-menu-item.entity";
export { Sponsor } from "./sponsor.entity";
export { Plan } from "./plan.entity";
export { Member } from "./member.entity";
export { MemberModality } from "./member-modality.entity";
export { Charge } from "./charge.entity";
export { Payment } from "./payment.entity";
export { AuditLog } from "./audit-log.entity";
export { ReminderLog } from "./reminder-log.entity";
export { TranslationCache } from "./translation-cache.entity";
export { HistoryMilestone } from "./history-milestone.entity";
export { ContentTranslation } from "./content-translation.entity";
export { NavItem } from "./nav-item.entity";
export { PriceGroup } from "./price-group.entity";
export { BillingSettings } from "./billing-settings.entity";
export { Notification } from "./notification.entity";
export { NotificationRecipient } from "./notification-recipient.entity";
export { SlugRedirect } from "./slug-redirect.entity";
export { EmailLayout, EMAIL_LAYOUT_ID } from "./email-layout.entity";
export { SmtpSettings, SMTP_SETTINGS_ID } from "./smtp-settings.entity";
export { EmailTemplate } from "./email-template.entity";
export { PushSubscription } from "./push-subscription.entity";
export { PublicPushSubscription } from "./public-push-subscription.entity";
export { PublicPushDelivery } from "./public-push-delivery.entity";
export { CustomPage } from "./custom-page.entity";
export { GraduationRank } from "./graduation-rank.entity";
export { MemberGraduation } from "./member-graduation.entity";
export { GraduationSession } from "./graduation-session.entity";
export { GraduationSessionCandidate } from "./graduation-session-candidate.entity";
export type { ContentTranslationSource } from "./content-translation.entity";

import { User } from "./user.entity";
import { Session } from "./session.entity";
import { Account } from "./account.entity";
import { Verification } from "./verification.entity";
import { Passkey } from "./passkey.entity";
import { TwoFactor } from "./two-factor.entity";
import { SiteHome } from "./site-home.entity";
import { Person } from "./person.entity";
import { PersonMilestone } from "./person-milestone.entity";
import { PersonCredential } from "./person-credential.entity";
import { PersonModality } from "./person-modality.entity";
import { TrainingSlot } from "./training-slot.entity";
import { TrainingSlotModality } from "./training-slot-modality.entity";
import { ScheduleException } from "./schedule-exception.entity";
import { Event } from "./event.entity";
import { Post } from "./post.entity";
import { GalleryItem } from "./gallery-item.entity";
import { GalleryAlbum } from "./gallery-album.entity";
import { ContactSettings } from "./contact-settings.entity";
import { Enrollment } from "./enrollment.entity";
import { ModuleFlag } from "./module-flag.entity";
import { AssistantSqlScopeView } from "./assistant-sql-scope-view.entity";
import { AssistantDocument } from "./assistant-document.entity";
import { AssistantDocumentPage } from "./assistant-document-page.entity";
import { SiteSettings } from "./site-settings.entity";
import { PageContent } from "./page-content.entity";
import { Modality } from "./modality.entity";
import { FaqItem } from "./faq-item.entity";
import { AssociationPost } from "./association-post.entity";
import { AssociationMenuCategory } from "./association-menu-category.entity";
import { AssociationMenuItem } from "./association-menu-item.entity";
import { Sponsor } from "./sponsor.entity";
import { Plan } from "./plan.entity";
import { Member } from "./member.entity";
import { MemberModality } from "./member-modality.entity";
import { Charge } from "./charge.entity";
import { Payment } from "./payment.entity";
import { AuditLog } from "./audit-log.entity";
import { ReminderLog } from "./reminder-log.entity";
import { TranslationCache } from "./translation-cache.entity";
import { HistoryMilestone } from "./history-milestone.entity";
import { ContentTranslation } from "./content-translation.entity";
import { NavItem } from "./nav-item.entity";
import { PriceGroup } from "./price-group.entity";
import { BillingSettings } from "./billing-settings.entity";
import { Notification } from "./notification.entity";
import { NotificationRecipient } from "./notification-recipient.entity";
import { SlugRedirect } from "./slug-redirect.entity";
import { EmailLayout } from "./email-layout.entity";
import { SmtpSettings } from "./smtp-settings.entity";
import { EmailTemplate } from "./email-template.entity";
import { PushSubscription } from "./push-subscription.entity";
import { PublicPushSubscription } from "./public-push-subscription.entity";
import { PublicPushDelivery } from "./public-push-delivery.entity";
import { CustomPage } from "./custom-page.entity";
import { GraduationRank } from "./graduation-rank.entity";
import { MemberGraduation } from "./member-graduation.entity";
import { GraduationSession } from "./graduation-session.entity";
import { GraduationSessionCandidate } from "./graduation-session-candidate.entity";

/** All TypeORM entities registered with the DataSource / Nest TypeOrmModule. */
export const entities = [
  User,
  Session,
  Account,
  Verification,
  Passkey,
  TwoFactor,
  SiteHome,
  Person,
  PersonMilestone,
  PersonCredential,
  PersonModality,
  TrainingSlot,
  TrainingSlotModality,
  ScheduleException,
  Event,
  Post,
  GalleryItem,
  GalleryAlbum,
  ContactSettings,
  Enrollment,
  ModuleFlag,
  AssistantSqlScopeView,
  AssistantDocument,
  AssistantDocumentPage,
  SiteSettings,
  PageContent,
  Modality,
  FaqItem,
  AssociationPost,
  AssociationMenuCategory,
  AssociationMenuItem,
  Sponsor,
  Plan,
  Member,
  MemberModality,
  Charge,
  Payment,
  AuditLog,
  ReminderLog,
  TranslationCache,
  HistoryMilestone,
  ContentTranslation,
  NavItem,
  PriceGroup,
  BillingSettings,
  Notification,
  NotificationRecipient,
  SlugRedirect,
  EmailLayout,
  SmtpSettings,
  EmailTemplate,
  PushSubscription,
  PublicPushSubscription,
  PublicPushDelivery,
  CustomPage,
  GraduationRank,
  MemberGraduation,
  GraduationSession,
  GraduationSessionCandidate,
] as const;
