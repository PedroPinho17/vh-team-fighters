import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  SetMetadata,
  createParamDecorator,
} from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import { Reflector } from "@nestjs/core";
import { isBackofficeRole, pendingSecondFactor } from "@vh/shared";
import { auth, type SessionUser } from "./auth";
import { DEACTIVATED_ACCOUNT_MESSAGE } from "./reject-deactivated-session";

export type { SessionUser };

export const TWO_FACTOR_REQUIRED_CODE = "TWO_FACTOR_REQUIRED";
export const TWO_FACTOR_SETUP_MESSAGE =
  "Para usar o backoffice com este perfil, configura primeiro o segundo fator (aplicação de autenticação ou chave de acesso).";
export const TWO_FACTOR_VERIFY_MESSAGE =
  "Esta sessão não usou o segundo fator. Termina a sessão e entra de novo com o código ou com a chave de acesso.";

const ALLOW_PENDING_SECOND_FACTOR = "allowPendingSecondFactor";

/**
 * Routes that a management user must reach while still setting up the second factor
 * (for example recording a passkey just added). Everything else waits for it.
 */
export const AllowPendingSecondFactor = () => SetMetadata(ALLOW_PENDING_SECOND_FACTOR, true);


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
  constructor(private readonly reflector?: Reflector) {}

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
    const pending = pendingSecondFactor({
      role: user.role,
      twoFactorEnabled: user.twoFactorEnabled,
      authMethod: (session.session as { authMethod?: unknown }).authMethod,
    });
    const allowPending = this.reflector?.getAllAndOverride<boolean>(ALLOW_PENDING_SECOND_FACTOR, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (pending && !allowPending) {
      throw new ForbiddenException({
        statusCode: 403,
        code: TWO_FACTOR_REQUIRED_CODE,
        reason: pending,
        message: pending === "setup" ? TWO_FACTOR_SETUP_MESSAGE : TWO_FACTOR_VERIFY_MESSAGE,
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
