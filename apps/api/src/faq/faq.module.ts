import { Module } from "@nestjs/common";
import { FaqController } from "./faq.controller";
import { FaqService } from "./faq.service";
import { SiteContentModule } from "../site-content/site-content.module";

@Module({
  imports: [SiteContentModule],
  controllers: [FaqController],
  providers: [FaqService],
})
export class FaqModule {}
