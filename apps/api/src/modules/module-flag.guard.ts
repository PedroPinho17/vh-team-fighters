import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { ModuleFlagKey } from "@vh/database";
import { REQUIRE_MODULE_KEY } from "./module.decorator";
import { ModulesService } from "./modules.service";

@Injectable()
export class ModuleFlagGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ModulesService) private readonly modules: ModulesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const key = this.reflector.getAllAndOverride<ModuleFlagKey | undefined>(
      REQUIRE_MODULE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!key) return true;

    const enabled = await this.modules.isEnabled(key);
    if (enabled) return true;

    const path = context.switchToHttp().getRequest()?.url ?? "";
    if (typeof path === "string" && path.includes("/api/admin/")) {
      throw new ForbiddenException(`O módulo «${key}» está desactivado.`);
    }
    throw new NotFoundException();
  }
}
