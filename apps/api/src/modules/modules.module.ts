import { Global, Module } from "@nestjs/common";
import { ModulesController } from "./modules.controller";
import { ModulesService } from "./modules.service";
import { ModuleFlagGuard } from "./module-flag.guard";
import { RedisModule } from "../redis/redis.module";

@Global()
@Module({
  imports: [RedisModule],
  controllers: [ModulesController],
  providers: [ModulesService, ModuleFlagGuard],
  exports: [ModulesService, ModuleFlagGuard],
})
export class ModulesModule {}
