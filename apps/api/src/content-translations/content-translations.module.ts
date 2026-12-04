import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { BillingModule } from "../billing/billing.module";
import { RedisModule } from "../redis/redis.module";
import { TranslateModule } from "../translate/translate.module";
import { CONTENT_TRANSLATION_REFRESH_QUEUE } from "./content-translation-refresh.constants";
import { ContentTranslationRefreshProcessor } from "./content-translation-refresh.processor";
import { ContentTranslationsController } from "./content-translations.controller";
import { ContentTranslationsService } from "./content-translations.service";

/**
 * Admin API for per-language CMS text. Repositories come from the global DatabaseModule;
 * the public read side (ContentTranslationResolver) lives in TranslateModule.
 *
 * Also owns the background refresh of stale DeepL rows and exports
 * ContentTranslationsService, which CMS modules use to drop the translations of a deleted
 * entity and to queue that refresh after a Portuguese save.
 */
@Module({
  imports: [
    BillingModule,
    RedisModule,
    TranslateModule,
    BullModule.registerQueue({ name: CONTENT_TRANSLATION_REFRESH_QUEUE }),
  ],
  controllers: [ContentTranslationsController],
  providers: [ContentTranslationsService, ContentTranslationRefreshProcessor],
  exports: [ContentTranslationsService],
})
export class ContentTranslationsModule {}
