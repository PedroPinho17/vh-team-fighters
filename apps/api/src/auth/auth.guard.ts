import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  createParamDecorator,
} from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import { BACKOFFICE_ROLES as SHARED_BACKOFFICE_ROLES, isBackofficeRole } from "@vh/shared";
import { auth, type SessionUser } from "./auth";
import { DEACTIVATED_ACCOUNT_MESSAGE } from "./reject-deactivated-session";

export type { SessionUser };

const BACKOFFICE_ROLES = new Set<string>(SHARED_BACKOFFICE_ROLES);

@Injectable()
export class AuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session?.user) {
      throw new UnauthorizedException();
    }
    const user = session.user as SessionUser;
    if (user.active === false) {
      throw new ForbiddenException(DEACTIVATED_ACCOUNT_MESSAGE);
    }
    req.user = session.user;
    req.session = session.session;
    return true;
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session?.user) {
      throw new UnauthorizedException();
    }
    const user = session.user as SessionUser;
    if (user.active === false) {
      throw new ForbiddenException(DEACTIVATED_ACCOUNT_MESSAGE);
    }
    if (!isBackofficeRole(user.role)) {
      throw new ForbiddenException("Sem permissão para o backoffice.");
    }
    if (user.mustChangePassword) {
      throw new ForbiddenException({
        statusCode: 403,
        code: "MUST_CHANGE_PASSWORD",
        message: "É necessário alterar a password antes de usar o backoffice.",
      });
    }
    req.user = session.user;
    req.session = session.session;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionUser => {
    const req = ctx.switchToHttp().getRequest();
    return req.user;
  },
);
