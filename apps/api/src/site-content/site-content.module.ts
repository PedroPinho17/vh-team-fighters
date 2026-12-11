import { Module } from "@nestjs/common";
import { SiteContentController } from "./site-content.controller";
import { SiteContentService } from "./site-content.service";
import { GeocodingService } from "./geocoding.service";
import { BillingModule } from "../billing/billing.module";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { MediaModule } from "../media/media.module";
import { RedisModule } from "../redis/redis.module";

@Module({
  imports: [RedisModule, ContentTranslationsModule, MediaModule, BillingModule],
  controllers: [SiteContentController],
  providers: [SiteContentService, GeocodingService],
  exports: [SiteContentService],
})
export class SiteContentModule {}
