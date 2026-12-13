import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { MediaModule } from "../media/media.module";
import { PdfModule } from "../pdf";
import { RedisModule } from "../redis/redis.module";
import { MembersController } from "./members.controller";
import { MembersImportController } from "./members-import.controller";
import { MembersImportService } from "./members-import.service";
import { MembersService } from "./members.service";
import { MemberGdprService } from "./member-gdpr.service";
import { MembersWelcomeMailer } from "./members-welcome.mailer";

@Module({
  imports: [BillingModule, MediaModule, PdfModule, RedisModule],
  controllers: [MembersController, MembersImportController],
  providers: [MembersService, MemberGdprService, MembersImportService, MembersWelcomeMailer],
  exports: [MembersService],
})
export class MembersModule {}
