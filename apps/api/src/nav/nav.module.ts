import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { CustomPagesModule } from "../custom-pages/custom-pages.module";
import { HistoryModule } from "../history/history.module";
import { RedisModule } from "../redis/redis.module";
import { NavController } from "./nav.controller";
import { NavService } from "./nav.service";

/**
 * CMS-managed public menu. Repositories (global DatabaseModule) and ModulesService
 * (global ModulesModule) are available everywhere; HistoryService is reused for the
 * "history is empty" rule and BillingModule provides the audit trail.
 */
@Module({
  imports: [
    BillingModule,
    ContentTranslationsModule,
    CustomPagesModule,
    HistoryModule,
    RedisModule,
  ],
  controllers: [NavController],
  providers: [NavService],
})
export class NavModule {}
