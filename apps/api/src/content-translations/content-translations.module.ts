import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { RedisModule } from "../redis/redis.module";
import { TranslateModule } from "../translate/translate.module";
import { ContentTranslationsController } from "./content-translations.controller";
import { ContentTranslationsService } from "./content-translations.service";

/**
 * Admin API for per-language CMS text. Repositories come from the global DatabaseModule;
 * the public read side (ContentTranslationResolver) lives in TranslateModule.
 */
@Module({
  imports: [BillingModule, RedisModule, TranslateModule],
  controllers: [ContentTranslationsController],
  providers: [ContentTranslationsService],
  exports: [ContentTranslationsService],
})
export class ContentTranslationsModule {}
