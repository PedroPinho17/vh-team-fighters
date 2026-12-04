import { Module } from "@nestjs/common";
import { AssociacaoController } from "./associacao.controller";
import { AssociacaoService } from "./associacao.service";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { RedisModule } from "../redis/redis.module";

@Module({
  imports: [RedisModule, ContentTranslationsModule],
  controllers: [AssociacaoController],
  providers: [AssociacaoService],
})
export class AssociacaoModule {}
