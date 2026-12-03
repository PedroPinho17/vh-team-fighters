import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { MeController } from "./me.controller";
import { AuthPoolShutdown } from "./auth-pool.shutdown";
import { DatabaseModule } from "../database/database.module";

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, MeController],
  providers: [AuthPoolShutdown],
})
export class AuthModule {}
