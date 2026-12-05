import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { MeController } from "./me.controller";
import { AuthPoolShutdown } from "./auth-pool.shutdown";
import { BillingModule } from "../billing/billing.module";
import { DatabaseModule } from "../database/database.module";
import { MediaModule } from "../media/media.module";

@Module({
  imports: [DatabaseModule, BillingModule, MediaModule],
  controllers: [AuthController, MeController],
  providers: [AuthPoolShutdown],
})
export class AuthModule {}
