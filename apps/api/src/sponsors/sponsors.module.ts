import { Module } from "@nestjs/common";
import { SponsorsController } from "./sponsors.controller";
import { SponsorsService } from "./sponsors.service";
import { RedisModule } from "../redis/redis.module";

@Module({
  imports: [RedisModule],
  controllers: [SponsorsController],
  providers: [SponsorsService],
})
export class SponsorsModule {}
