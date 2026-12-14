import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, Response } from "express";
import { DataSource, Not, Repository } from "typeorm";
import {
  Account,
  CREDENTIAL_PROVIDER_ID,
  Passkey,
  TwoFactor,
  User,
} from "@vh/database";
import { pendingSecondFactor } from "@vh/shared";
import { AuditService } from "../billing/audit.service";
import { isMediaKey } from "../media/media-folders";
import { MediaService } from "../media/media.service";
import { AdminGuard, AllowPendingSecondFactor, AuthGuard, CurrentUser, type SessionUser } from "./auth.guard";
import { RequireBackoffice } from "./require-permission.decorator";
import { PermissionGuard } from "./permission.guard";
import { forwardSetCookies } from "./forward-set-cookies";
import { LAST_AUTH_METHOD_MESSAGE } from "./last-auth-method";
import {
  ChangePasswordDto,
  PasskeyAddedDto,
  RenamePasskeyDto,
  UpdateProfileDto,
} from "./me.dto";
const COMMON_WEAK_PASSWORDS = new Set([
  "password123!",
  "password123456",
  "123456789012",
  "qwertyuiopas",
  "adminadmin12",
]);

/**
 * How the second factor is asked at sign-in. Better Auth marks the TOTP row `verified` only after
 * the first app code; an account enabled through a code by email has no verified row.
 */
export function twoFactorMethodOf(
  twoFactorEnabled: boolean | null | undefined,
  totp: { verified?: boolean | null } | null | undefined,
): "app" | "email" | null {
  if (twoFactorEnabled !== true) return null;
  return totp?.verified === true ? "app" : "email";
}

const AVATAR_CLAIMED_MESSAGE =
  "Esta imagem de perfil já está associada a outra conta.";

function assertPasswordChangeAllowed(currentPassword: string, newPassword: string): void {
  if (newPassword === currentPassword) {
    throw new BadRequestException(
      "A nova password não pode ser igual à password atual.",
    );
  }
  if (COMMON_WEAK_PASSWORDS.has(newPassword.toLowerCase())) {
    throw new BadRequestException("Escolha uma password mais forte.");
  }
}

function assertAvatarKey(key: string): void {
  if (!isMediaKey(key) || !key.startsWith("avatars/")) {
    throw new BadRequestException("A imagem de perfil tem de ser uma chave em avatars/.");
  }
}

@Controller("api/admin/me")
export class MeController {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Account)
    private readonly accounts: Repository<Account>,
    @InjectRepository(Passkey)
    private readonly passkeys: Repository<Passkey>,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(MediaService) private readonly media: MediaService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  async getProfile(@CurrentUser() session: SessionUser) {
    const user = await this.requireUser(session.id);
    return this.toProfile(user);
  }

  @Patch()
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  async updateProfile(@CurrentUser() session: SessionUser, @Body() dto: UpdateProfileDto) {
    if (dto.name === undefined && dto.image === undefined) {
      throw new BadRequestException("Indica o nome e/ou a imagem a atualizar.");
    }

    const user = await this.requireUser(session.id);
    const previousImage = user.image;

    if (dto.name !== undefined) {
      user.name = dto.name;
    }

    if (dto.image !== undefined) {
      if (dto.image !== null) {
        assertAvatarKey(dto.image);
        const claimed = await this.users.exists({
          where: { image: dto.image, id: Not(user.id) },
        });
        if (claimed) {
          throw new ConflictException(AVATAR_CLAIMED_MESSAGE);
        }
      }
      user.image = dto.image;
    }

    await this.users.save(user);

    if (dto.name !== undefined) {
      await this.audit.record({
        actorUserId: user.id,
        actorRole: user.role,
        action: "PROFILE_NAME_UPDATED",
        entityType: "user",
        entityId: user.id,
        metadata: { name: user.name },
      });
    }

    if (dto.image !== undefined) {
      const removed = dto.image === null;
      await this.audit.record({
        actorUserId: user.id,
        actorRole: user.role,
        action: removed ? "PROFILE_AVATAR_REMOVED" : "PROFILE_AVATAR_UPDATED",
        entityType: "user",
        entityId: user.id,
        metadata: { image: user.image },
      });
      if (previousImage && previousImage !== user.image) {
        const stillReferenced = await this.users.exists({
          where: { image: previousImage, id: Not(user.id) },
        });
        if (!stillReferenced) {
          await this.media.tryDeleteAvatar(previousImage);
        }
      }
    }

    return this.toProfile(user);
  }

  @Get("auth-methods")
  @UseGuards(AdminGuard, PermissionGuard)
  @AllowPendingSecondFactor()
  @RequireBackoffice()
  async authMethods(@CurrentUser() session: SessionUser, @Req() req: Request) {
    const [credential, passkeyCount] = await Promise.all([
      this.accounts.findOne({
        where: { userId: session.id, providerId: CREDENTIAL_PROVIDER_ID },
        select: { id: true },
      }),
      this.passkeys.count({ where: { userId: session.id } }),
    ]);
    const user = await this.requireUser(session.id);
    const totp = user.twoFactorEnabled
      ? await this.users.manager.findOne(TwoFactor, {
          where: { userId: session.id },
          select: { id: true, verified: true },
        })
      : null;
    return {
      hasPassword: Boolean(credential),
      passkeyCount,
      twoFactorEnabled: user.twoFactorEnabled === true,
      /** app (code from an authenticator app, email as fallback) or email only; null when off. */
      twoFactorMethod: twoFactorMethodOf(user.twoFactorEnabled, totp),
      /** setup / verify while a management account still lacks the second factor; null when done. */
      secondFactor: pendingSecondFactor({
        role: user.role,
        twoFactorEnabled: user.twoFactorEnabled,
        authMethod: (req as Request & { session?: { authMethod?: unknown } }).session?.authMethod,
      }),
    };
  }

  @Post("passkeys/registered")
  @UseGuards(AdminGuard, PermissionGuard)
  @AllowPendingSecondFactor()
  @RequireBackoffice()
  async passkeyRegistered(@CurrentUser() session: SessionUser, @Body() dto: PasskeyAddedDto) {
    const passkey = await this.passkeys.findOne({
      where: { id: dto.id, userId: session.id },
    });
    if (!passkey) {
      throw new NotFoundException("Passkey não encontrada.");
    }
    await this.audit.record({
      actorUserId: session.id,
      actorRole: session.role ?? null,
      action: "PROFILE_PASSKEY_ADDED",
      entityType: "passkey",
      entityId: passkey.id,
      metadata: { name: dto.name ?? passkey.name },
    });
    return { ok: true };
  }

  /** Called by the web after Better Auth verified the first TOTP code: audit trail only. */
  @Post("two-factor/enabled")
  @UseGuards(AdminGuard, PermissionGuard)
  @AllowPendingSecondFactor()
  @RequireBackoffice()
  async twoFactorEnabled(@CurrentUser() session: SessionUser) {
    const user = await this.requireUser(session.id);
    if (!user.twoFactorEnabled) {
      throw new NotFoundException("O segundo fator ainda não está ativo nesta conta.");
    }
    await this.audit.record({
      actorUserId: session.id,
      actorRole: session.role ?? null,
      action: "PROFILE_TWO_FACTOR_ENABLED",
      entityType: "User",
      entityId: session.id,
    });
    return { ok: true };
  }

  /** Called by the web after Better Auth turned the second factor off (optional roles only): audit trail. */
  @Post("two-factor/disabled")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  async twoFactorDisabled(@CurrentUser() session: SessionUser) {
    const user = await this.requireUser(session.id);
    if (user.twoFactorEnabled) {
      throw new ConflictException("O segundo fator continua ativo nesta conta.");
    }
    await this.audit.record({
      actorUserId: session.id,
      actorRole: session.role ?? null,
      action: "PROFILE_TWO_FACTOR_DISABLED",
      entityType: "User",
      entityId: session.id,
    });
    return { ok: true };
  }

  @Patch("passkeys/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  async renamePasskey(
    @CurrentUser() session: SessionUser,
    @Param("id") id: string,
    @Body() dto: RenamePasskeyDto,
  ) {
    const passkey = await this.passkeys.findOne({ where: { id, userId: session.id } });
    if (!passkey) {
      throw new NotFoundException("Passkey não encontrada.");
    }
    passkey.name = dto.name;
    await this.passkeys.save(passkey);
    await this.audit.record({
      actorUserId: session.id,
      actorRole: session.role ?? null,
      action: "PROFILE_PASSKEY_RENAMED",
      entityType: "passkey",
      entityId: passkey.id,
      metadata: { name: passkey.name },
    });
    return {
      id: passkey.id,
      name: passkey.name,
      deviceType: passkey.deviceType,
      createdAt: passkey.createdAt,
    };
  }

  @Delete("passkeys/:id")
  @UseGuards(AdminGuard, PermissionGuard)
  @RequireBackoffice()
  async deletePasskey(@CurrentUser() session: SessionUser, @Param("id") id: string) {
    const deleted = await this.dataSource.transaction(async (manager) => {
      // Serialize last-method checks against concurrent deletes.
      await manager.findOne(User, {
        where: { id: session.id },
        lock: { mode: "pessimistic_write" },
      });

      const passkey = await manager.findOne(Passkey, { where: { id, userId: session.id } });
      if (!passkey) {
        throw new NotFoundException("Passkey não encontrada.");
      }

      const [credential, passkeyCount] = await Promise.all([
        manager.findOne(Account, {
          where: { userId: session.id, providerId: CREDENTIAL_PROVIDER_ID },
          select: { id: true },
        }),
        manager.count(Passkey, { where: { userId: session.id } }),
      ]);

      if (!credential && passkeyCount <= 1) {
        throw new ConflictException(LAST_AUTH_METHOD_MESSAGE);
      }

      await manager.delete(Passkey, { id: passkey.id, userId: session.id });
      return passkey;
    });

    await this.audit.record({
      actorUserId: session.id,
      actorRole: session.role ?? null,
      action: "PROFILE_PASSKEY_DELETED",
      entityType: "passkey",
      entityId: deleted.id,
      metadata: { name: deleted.name },
    });
    return { ok: true };
  }

  /**
   * Change password even when mustChangePassword blocks AdminGuard.
   * With revokeOtherSessions Better Auth deletes every session then sets a new
   * session cookie — forward those Set-Cookie headers so the current browser stays signed in.
   */
  @Post("change-password")
  @UseGuards(AuthGuard, PermissionGuard)
  @RequireBackoffice()
  async changePassword(
    @CurrentUser() user: SessionUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    assertPasswordChangeAllowed(dto.currentPassword, dto.newPassword);

    // Lazy import avoids a circular load with auth.ts (hooks → pool → …).
    const { auth } = await import("./auth");
    const result = await auth.api.changePassword({
      body: {
        currentPassword: dto.currentPassword,
        newPassword: dto.newPassword,
        revokeOtherSessions: true,
      },
      headers: fromNodeHeaders(req.headers),
      returnHeaders: true,
    });

    forwardSetCookies(res, result.headers);

    await this.users.update({ id: user.id }, { mustChangePassword: false });

    await this.audit.record({
      actorUserId: user.id,
      actorRole: user.role ?? null,
      action: "PROFILE_PASSWORD_CHANGED",
      entityType: "user",
      entityId: user.id,
      metadata: null,
    });

    return { ok: true };
  }

  private async requireUser(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException("Utilizador não encontrado.");
    }
    return user;
  }

  private toProfile(user: User) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      image: user.image,
      updatedAt: user.updatedAt,
    };
  }
}

export { AVATAR_CLAIMED_MESSAGE };
export { LAST_AUTH_METHOD_MESSAGE } from "./last-auth-method";
