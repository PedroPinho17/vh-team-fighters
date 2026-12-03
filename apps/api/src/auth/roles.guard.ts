import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { UserRole } from "@vh/database";
import { ROLES_KEY } from "./roles.decorator";
import type { SessionUser } from "./auth";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowed = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowed || allowed.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const user = req.user as SessionUser | undefined;
    const role = user?.role;

    if (!role || role === UserRole.NONE) {
      throw new ForbiddenException("Sem permissão para este recurso.");
    }

    if (role === UserRole.SUPER_ADMIN) {
      return true;
    }

    if (!allowed.includes(role as UserRole)) {
      throw new ForbiddenException("Sem permissão para este recurso.");
    }

    return true;
  }
}
