import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { RedisModule } from "../redis/redis.module";
import { CustomPagesController } from "./custom-pages.controller";
import { CustomPagesService } from "./custom-pages.service";

@Module({
  imports: [BillingModule, ContentTranslationsModule, RedisModule],
  controllers: [CustomPagesController],
  providers: [CustomPagesService],
  exports: [CustomPagesService],
})
export class CustomPagesModule {}
