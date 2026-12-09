import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { can, isBackofficeRole, type PermissionArea } from "@vh/shared";
import type { SessionUser } from "./auth";
import { BACKOFFICE_ACCESS_KEY, PERMISSION_KEY } from "./require-permission.decorator";

const FORBIDDEN_MESSAGE = "Sem permissão para este recurso.";

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permission = this.reflector.getAllAndOverride<PermissionArea | undefined>(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    const backoffice = this.reflector.getAllAndOverride<boolean | undefined>(BACKOFFICE_ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!permission && !backoffice) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const user = req.user as SessionUser | undefined;
    const role = user?.role;

    if (!role || !isBackofficeRole(role)) {
      throw new ForbiddenException(FORBIDDEN_MESSAGE);
    }

    if (backoffice) {
      return true;
    }

    if (permission && can(role, permission)) {
      return true;
    }

    throw new ForbiddenException(FORBIDDEN_MESSAGE);
  }
}