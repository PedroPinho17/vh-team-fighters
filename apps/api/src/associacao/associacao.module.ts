import { Module } from "@nestjs/common";
import { AssociacaoController } from "./associacao.controller";
import { AssociacaoService } from "./associacao.service";
import { AssociationMenuController } from "./associacao-menu.controller";
import { AssociationMenuService } from "./associacao-menu.service";
import { ContentTranslationsModule } from "../content-translations/content-translations.module";
import { RedisModule } from "../redis/redis.module";
import { PushModule } from "../push/push.module";

@Module({
  imports: [RedisModule, ContentTranslationsModule, PushModule],
  // The menu controller goes first: its `/api/admin/associacao/ementa…` routes must be
  // registered before AssociacaoController's `/api/admin/associacao/:id`.
  controllers: [AssociationMenuController, AssociacaoController],
  providers: [AssociacaoService, AssociationMenuService],
})
export class AssociacaoModule {}
