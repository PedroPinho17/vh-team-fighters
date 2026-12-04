import { Module } from "@nestjs/common";
import { SiteContentController } from "./site-content.controller";
import { SiteContentService } from "./site-content.service";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { RedisModule } from "../redis/redis.module";

@Module({
  imports: [RedisModule, ContentTranslationsModule],
  controllers: [SiteContentController],
  providers: [SiteContentService],
  exports: [SiteContentService],
})
export class SiteContentModule {}
