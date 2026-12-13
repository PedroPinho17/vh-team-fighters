import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { BullModule } from "@nestjs/bullmq";
import { DatabaseModule } from "./database/database.module";
import { RedisModule } from "./redis/redis.module";
import { AuthModule } from "./auth/auth.module";
import { HealthModule } from "./health/health.module";
import { HomeModule } from "./home/home.module";
import { PeopleModule } from "./people/people.module";
import { ScheduleModule } from "./schedule/schedule.module";
import { EventsModule } from "./events/events.module";
import { PostsModule } from "./posts/posts.module";
import { GalleryModule } from "./gallery/gallery.module";
import { ContactModule } from "./contact/contact.module";
import { EmailsModule } from "./emails/emails.module";
import { SmtpModule } from "./smtp/smtp.module";
import { EnrollmentsModule } from "./enrollments/enrollments.module";
import { MediaModule } from "./media/media.module";
import { ModulesModule } from "./modules/modules.module";
import { SiteContentModule } from "./site-content/site-content.module";
import { ModalitiesModule } from "./modalities/modalities.module";
import { FaqModule } from "./faq/faq.module";
import { AssociacaoModule } from "./associacao/associacao.module";
import { SponsorsModule } from "./sponsors/sponsors.module";
import { BillingModule } from "./billing/billing.module";
import { AuditRetentionModule } from "./audit-retention/audit-retention.module";
import { PlansModule } from "./plans/plans.module";
import { MembersModule } from "./members/members.module";
import { ChargesModule } from "./charges/charges.module";
import { RegistrationsModule } from "./registrations/registrations.module";
import { PaymentsModule } from "./payments/payments.module";
import { RemindersModule } from "./reminders/reminders.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PushModule } from "./push/push.module";
import { AuditModule } from "./audit/audit.module";
import { LlmModule } from "./llm/llm.module";
import { AdminAssistantModule } from "./admin-assistant/admin-assistant.module";
import { PublicChatModule } from "./public-chat/public-chat.module";
import { TranslateModule } from "./translate/translate.module";
import { HistoryModule } from "./history/history.module";
import { ContentTranslationsModule } from "./content-translations/content-translations.module";
import { UsersModule } from "./users/users.module";
import { NavModule } from "./nav/nav.module";
import { CustomPagesModule } from "./custom-pages/custom-pages.module";
import { GraduationsModule } from "./graduations/graduations.module";
import { AnalyticsModule } from "./analytics/analytics.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ["../../.env", ".env"] }),
    BullModule.forRoot({
      connection: {
        url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
      },
    }),
    DatabaseModule,
    RedisModule,
    ModulesModule,
    AuthModule,
    HealthModule,
    HomeModule,
    PeopleModule,
    ScheduleModule,
    EventsModule,
    PostsModule,
    GalleryModule,
    ContactModule,
    EnrollmentsModule,
    MediaModule,
    SiteContentModule,
    ModalitiesModule,
    FaqModule,
    AssociacaoModule,
    SponsorsModule,
    BillingModule,
    AuditRetentionModule,
    PlansModule,
    MembersModule,
    ChargesModule,
    RegistrationsModule,
    PaymentsModule,
    RemindersModule,
    NotificationsModule,
    PushModule,
    EmailsModule,
    SmtpModule,
    AuditModule,
    LlmModule,
    AdminAssistantModule,
    PublicChatModule,
    TranslateModule,
    HistoryModule,
    ContentTranslationsModule,
    UsersModule,
    NavModule,
    CustomPagesModule,
    GraduationsModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
