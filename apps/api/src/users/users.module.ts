import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import {
  Account,
  AuditLog,
  ContentTranslation,
  ModuleFlag,
  Passkey,
  Payment,
  Session,
  User,
} from "@vh/database";
import { BillingModule } from "../billing/billing.module";
import { UsersController } from "./users.controller";
import { UsersMailer } from "./users.mailer";
import { UsersService } from "./users.service";

@Module({
  imports: [
    BillingModule,
    TypeOrmModule.forFeature([
      User,
      Account,
      Session,
      Passkey,
      AuditLog,
      ContentTranslation,
      Payment,
      ModuleFlag,
    ]),
  ],
  controllers: [UsersController],
  providers: [UsersService, UsersMailer],
  exports: [UsersService],
})
export class UsersModule {}
