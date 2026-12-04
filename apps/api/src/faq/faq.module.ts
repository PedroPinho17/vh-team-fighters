import { Module } from "@nestjs/common";
import { FaqController } from "./faq.controller";
import { FaqService } from "./faq.service";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { SiteContentModule } from "../site-content/site-content.module";

@Module({
  imports: [SiteContentModule, ContentTranslationsModule],
  controllers: [FaqController],
  providers: [FaqService],
})
export class FaqModule {}
