import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Charge, Enrollment, Member, Modality, Payment } from "@vh/database";
import { BillingModule } from "../billing/billing.module";
import { AnalyticsController } from "./analytics.controller";
import { AnalyticsService } from "./analytics.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([Member, Payment, Charge, Modality, Enrollment]),
    BillingModule,
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}