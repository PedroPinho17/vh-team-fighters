import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { DatabaseModule } from "../database/database.module";
import { MediaModule } from "../media/media.module";
import { RedisModule } from "../redis/redis.module";

@Module({
  imports: [DatabaseModule, RedisModule, MediaModule],
  controllers: [HealthController],
})
export class HealthModule {}
