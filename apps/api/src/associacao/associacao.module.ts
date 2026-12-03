import { Module } from "@nestjs/common";
import { AssociacaoController } from "./associacao.controller";
import { AssociacaoService } from "./associacao.service";
import { RedisModule } from "../redis/redis.module";

@Module({
  imports: [RedisModule],
  controllers: [AssociacaoController],
  providers: [AssociacaoService],
})
export class AssociacaoModule {}
