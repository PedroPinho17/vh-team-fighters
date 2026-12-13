import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { hashPassword } from "better-auth/crypto";
import { DataSource, type EntityManager, Repository } from "typeorm";
import {
  Account,
  AuditLog,
  CREDENTIAL_PROVIDER_ID,
  ContentTranslation,
  ModuleFlag,
  Passkey,
  Payment,
  Session,
  TwoFactor,
  User,
  UserRole,
  credentialAccountFields,
} from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { escapeLike, parseBool, parsePagination } from "../billing/pagination";
import { isUniqueViolation } from "../common/db-errors";
import {
  type CreateUserDto,
  type PublicUser,
  type UpdateUserDto,
  type UserCredentialsResult,
  type UserDeleteResult,
  toPublicUser,
} from "./users.dto";
import { can, canAssignRole, canModifyUser, isSuperAdmin } from "@vh/shared";
import { UsersMailer } from "./users.mailer";
import { generateTemporaryPassword } from "./users.password";

export type UserActor = { id: string; role?: string };

export type UserFilters = {
  q?: string;
  role?: string;
  active?: string | boolean;
  page?: string | number;
  limit?: string | number;
};

export const REMOVED_USER_NAME = "Utilizador removido";

export const USER_MESSAGES = {
  notFound: "Utilizador não encontrado.",
  emailTaken: "Já existe um utilizador com este email.",
  selfDelete: "Não podes eliminar a tua própria conta.",
  selfDemote: "Não podes remover o teu próprio papel de Super Admin.",
  selfRoleChange: "Não podes alterar o teu próprio papel.",
  cannotManageSuperAdmin: "Não é possível alterar um Super Administrador.",
  cannotAssignSuperAdmin: "Apenas um Super Administrador pode atribuir esse papel.",
  cannotManageUsers: "Sem permissão para gerir utilizadores.",
  cannotAssignHigherRole: "Só pode atribuir uma função do seu nível ou abaixo.",
  cannotManagePeer:
    "Só podes gerir utilizadores com um papel inferior ao teu. Pede a um Super Administrador.",
  selfDeactivate: "Não podes desativar a tua própria conta.",
  lastSuperAdminDelete: "Não é possível eliminar o último Super Admin ativo.",
  lastSuperAdminDemote: "Não é possível despromover ou desativar o último Super Admin ativo.",
  removedAccount: "Esta conta foi removida e já não pode ser alterada.",
  twoFactorResetSuperAdminOnly: "Só um Super Administrador pode repor o segundo fator de outra conta.",
  twoFactorResetSelf: "Não podes repor o teu próprio segundo fator. Usa um código de recuperação ou pede a outro Super Administrador.",
  twoFactorNotSet: "Esta conta não tem segundo fator configurado.",
  deactivatedReason:
    "O utilizador tem registos associados (auditoria, traduções, pagamentos ou módulos), por isso foi desativado e anonimizado em vez de eliminado.",
} as const;

export function anonymisedEmail(id: string): string {
  return `deleted-${id}@invalid.local`;
}

function isAnonymised(user: User): boolean {
  return user.email === anonymisedEmail(user.id);
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(UsersMailer) private readonly mailer: UsersMailer,
  ) {}

  async list(filters: UserFilters) {
    const { page, limit, skip } = parsePagination(filters.page, filters.limit);
    if (filters.role && !(Object.values(UserRole) as string[]).includes(filters.role)) {
      throw new BadRequestException("Filtro «role» inválido.");
    }
    const qb = this.users.createQueryBuilder("u").orderBy("u.createdAt", "DESC").addOrderBy("u.id", "ASC");
    const search = filters.q?.trim();
    if (search) {
      qb.andWhere("(u.name ILIKE :q ESCAPE '\\' OR u.email ILIKE :q ESCAPE '\\')", {
        q: `%${escapeLike(search)}%`,
      });
    }
    if (filters.role) qb.andWhere("u.role = :role", { role: filters.role });
    const active = parseBool(filters.active);
    if (active !== undefined) qb.andWhere("u.active = :active", { active });
    const [rows, total] = await qb.skip(skip).take(limit).getManyAndCount();
    return { items: rows.map(toPublicUser), total, page, limit };
  }

  async get(id: string): Promise<PublicUser> {
    return toPublicUser(await this.requireUser(id));
  }

  async create(dto: CreateUserDto, actor: UserActor): Promise<UserCredentialsResult> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.users.findOne({ where: { email } });
    if (existing) throw new ConflictException(USER_MESSAGES.emailTaken);

    this.assertActorMayAssignRole(actor, dto.role);

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    let saved: User;
    try {
      saved = await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(User);
        const accounts = manager.getRepository(Account);
        await this.assertUniquePresident(manager, dto.role);
        const created = await users.save(
          users.create({
            name: dto.name.trim(),
            email,
            emailVerified: true,
            role: dto.role,
            mustChangePassword: true,
            active: true,
          }),
        );
        await accounts.save(accounts.create(credentialAccountFields(created.id, passwordHash)));
        await this.audit.record(
          {
            actorUserId: actor.id,
            actorRole: actor.role,
            action: "USER_CREATED",
            entityType: "User",
            entityId: created.id,
            metadata: { email, role: dto.role },
          },
          manager,
        );
        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(USER_MESSAGES.emailTaken);
      throw error;
    }

    return this.credentialsResult(saved, temporaryPassword, "created", actor);
  }

  async update(id: string, dto: UpdateUserDto, actor: UserActor): Promise<PublicUser> {
    const user = await this.requireUser(id);
    if (isAnonymised(user)) throw new ConflictException(USER_MESSAGES.removedAccount);

    const nextRole = dto.role ?? user.role;
    const nextActive = dto.active ?? user.active !== false;
    const demoting = user.role === UserRole.SUPER_ADMIN && nextRole !== UserRole.SUPER_ADMIN;
    const deactivating = user.active !== false && !nextActive;
    const guardLastSuperAdmin =
      user.role === UserRole.SUPER_ADMIN && user.active !== false && (demoting || deactivating);

    if (user.id === actor.id) {
      if (demoting) throw new ConflictException(USER_MESSAGES.selfDemote);
      if (deactivating) throw new ConflictException(USER_MESSAGES.selfDeactivate);
      if (dto.role !== undefined && dto.role !== user.role) {
        throw new ConflictException(USER_MESSAGES.selfRoleChange);
      }
    }
    // After the self checks (they only reject, with a more specific message).
    this.assertActorMayModifyTarget(actor, user);

    if (dto.role !== undefined && dto.role !== user.role) {
      this.assertActorMayAssignRole(actor, dto.role);
    }

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (dto.name !== undefined && dto.name.trim() !== user.name) {
      changes.name = { from: user.name, to: dto.name.trim() };
      user.name = dto.name.trim();
    }
    if (nextRole !== user.role) {
      changes.role = { from: user.role, to: nextRole };
      user.role = nextRole;
    }
    if (nextActive !== (user.active !== false)) {
      changes.active = { from: user.active !== false, to: nextActive };
      user.active = nextActive;
    }
    if (Object.keys(changes).length === 0) return toPublicUser(user);

    const roleChanged = changes.role !== undefined;

    const saved = await this.dataSource.transaction(async (manager) => {
      if (guardLastSuperAdmin) {
        await this.assertNotLastSuperAdmin(manager, USER_MESSAGES.lastSuperAdminDemote);
      }
      if (roleChanged) {
        await this.assertUniquePresident(manager, nextRole, user.id);
      }
      const result = await manager.getRepository(User).save(user);
      if (deactivating || roleChanged) {
        await manager.getRepository(Session).delete({ userId: user.id });
      }
      await this.audit.record(
        {
          actorUserId: actor.id,
          actorRole: actor.role,
          action: "USER_UPDATED",
          entityType: "User",
          entityId: user.id,
          metadata: { changes },
        },
        manager,
      );
      return result;
    });
    return toPublicUser(saved);
  }

  async remove(id: string, actor: UserActor): Promise<UserDeleteResult> {
    if (id === actor.id) throw new ConflictException(USER_MESSAGES.selfDelete);
    const user = await this.requireUser(id);
    this.assertActorMayModifyTarget(actor, user);
    const guardLastSuperAdmin = user.role === UserRole.SUPER_ADMIN && user.active !== false;

    return this.dataSource.transaction(async (manager) => {
      if (guardLastSuperAdmin) {
        await this.assertNotLastSuperAdmin(manager, USER_MESSAGES.lastSuperAdminDelete);
      }
      const dependencies = await this.countDependencies(manager, user.id);
      if (dependencies > 0) {
        const users = manager.getRepository(User);
        user.active = false;
        user.name = REMOVED_USER_NAME;
        user.email = anonymisedEmail(user.id);
        user.role = UserRole.NONE;
        user.mustChangePassword = true;
        user.image = null;
        await users.save(user);
        // Sessions, passkeys and every account row (credential password included).
        await manager.getRepository(Session).delete({ userId: user.id });
        await manager.getRepository(Passkey).delete({ userId: user.id });
        await manager.getRepository(Account).delete({ userId: user.id });
        await this.audit.record(
          {
            actorUserId: actor.id,
            actorRole: actor.role,
            action: "USER_DEACTIVATED",
            entityType: "User",
            entityId: user.id,
            metadata: { dependencies },
          },
          manager,
        );
        return { deactivated: true as const, reason: USER_MESSAGES.deactivatedReason };
      }

      await manager.getRepository(User).delete({ id: user.id });
      await this.audit.record(
        {
          actorUserId: actor.id,
          actorRole: actor.role,
          action: "USER_DELETED",
          entityType: "User",
          entityId: user.id,
          metadata: { email: user.email, role: user.role },
        },
        manager,
      );
      return { deleted: true as const };
    });
  }

  async resetPassword(id: string, actor: UserActor): Promise<UserCredentialsResult> {
    const user = await this.requireUser(id);
    if (isAnonymised(user)) throw new ConflictException(USER_MESSAGES.removedAccount);
    this.assertActorMayModifyTarget(actor, user);

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    const saved = await this.dataSource.transaction(async (manager) => {
      const accounts = manager.getRepository(Account);
      const credential = await accounts.findOne({
        where: { userId: user.id, providerId: CREDENTIAL_PROVIDER_ID },
      });
      if (credential) {
        credential.password = passwordHash;
        credential.accountId = user.id;
        await accounts.save(credential);
      } else {
        await accounts.save(accounts.create(credentialAccountFields(user.id, passwordHash)));
      }
      user.mustChangePassword = true;
      const result = await manager.getRepository(User).save(user);
      // Force a fresh login with the new password.
      await manager.getRepository(Session).delete({ userId: user.id });
      await this.audit.record(
        {
          actorUserId: actor.id,
          actorRole: actor.role,
          action: "USER_PASSWORD_RESET",
          entityType: "User",
          entityId: user.id,
          metadata: { email: user.email },
        },
        manager,
      );
      return result;
    });

    return this.credentialsResult(saved, temporaryPassword, "reset", actor);
  }

  /**
   * Recovery when someone lost both the authenticator app and the backup codes: a Super
   * Admin removes the TOTP of another account and ends its sessions. Management accounts
   * then have to set it up again before using the backoffice.
   */
  async resetTwoFactor(id: string, actor: UserActor): Promise<PublicUser> {
    if (!isSuperAdmin(actor.role)) throw new ForbiddenException(USER_MESSAGES.twoFactorResetSuperAdminOnly);
    if (id === actor.id) throw new ForbiddenException(USER_MESSAGES.twoFactorResetSelf);
    const user = await this.requireUser(id);
    if (isAnonymised(user)) throw new ConflictException(USER_MESSAGES.removedAccount);

    const saved = await this.dataSource.transaction(async (manager) => {
      const removed = await manager.getRepository(TwoFactor).delete({ userId: user.id });
      if (!user.twoFactorEnabled && !removed.affected) {
        throw new ConflictException(USER_MESSAGES.twoFactorNotSet);
      }
      user.twoFactorEnabled = false;
      const result = await manager.getRepository(User).save(user);
      await manager.getRepository(Session).delete({ userId: user.id });
      await this.audit.record(
        {
          actorUserId: actor.id,
          actorRole: actor.role,
          action: "USER_TWO_FACTOR_RESET",
          entityType: "User",
          entityId: user.id,
          metadata: { email: user.email },
        },
        manager,
      );
      return result;
    });
    return toPublicUser(saved);
  }

  /** Same level or below (canAssignRole); only a SUPER_ADMIN assigns SUPER_ADMIN. */
  private assertActorMayAssignRole(actor: UserActor, role: UserRole): void {
    if (isSuperAdmin(actor.role)) return;
    if (!can(actor.role, "sistema.utilizadores")) {
      throw new ForbiddenException(USER_MESSAGES.cannotManageUsers);
    }
    if (role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(USER_MESSAGES.cannotAssignSuperAdmin);
    }
    if (!canAssignRole(actor.role, role)) {
      throw new ForbiddenException(USER_MESSAGES.cannotAssignHigherRole);
    }
  }

  /**
   * Edit / deactivate / delete / reset-password: SUPER_ADMIN may manage anyone; any other
   * actor only accounts of a strictly lower rank (an ADMIN cannot touch the PRESIDENT,
   * another ADMIN, or their own account here — their profile lives under /api/admin/me).
   */
  private assertActorMayModifyTarget(actor: UserActor, target: User): void {
    if (target.role === UserRole.SUPER_ADMIN && !isSuperAdmin(actor.role)) {
      throw new ForbiddenException(USER_MESSAGES.cannotManageSuperAdmin);
    }
    if (!canModifyUser(actor.role, target.role)) {
      throw new ForbiddenException(USER_MESSAGES.cannotManagePeer);
    }
  }

  private async assertUniquePresident(
    manager: EntityManager,
    role: UserRole,
    excludeUserId?: string,
  ): Promise<void> {
    if (role !== UserRole.PRESIDENT) return;
    const existing = await manager.getRepository(User).findOne({ where: { role: UserRole.PRESIDENT } });
    if (existing && existing.id !== excludeUserId) {
      throw new ConflictException(
        `Já existe um Presidente (${existing.name}). Altere primeiro a função dessa pessoa.`,
      );
    }
  }

  private async requireUser(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException(USER_MESSAGES.notFound);
    return user;
  }

  /**
   * Lock every active SUPER_ADMIN row (FOR UPDATE), then refuse when only one remains.
   * Call inside the same transaction as the demotion / deactivation / delete so concurrent
   * requests serialise on the lock and cannot both pass a stale count.
   */
  private async assertNotLastSuperAdmin(manager: EntityManager, message: string) {
    const locked = await manager
      .getRepository(User)
      .createQueryBuilder("u")
      .setLock("pessimistic_write")
      .where("u.role = :role", { role: UserRole.SUPER_ADMIN })
      .andWhere("u.active = :active", { active: true })
      .orderBy("u.id", "ASC")
      .getMany();
    if (locked.length <= 1) throw new ConflictException(message);
  }

  /** Rows that reference the user by id with no ON DELETE CASCADE. */
  private async countDependencies(manager: EntityManager, userId: string): Promise<number> {
    const counts = await Promise.all([
      manager.getRepository(AuditLog).count({ where: { actorUserId: userId } }),
      manager.getRepository(ContentTranslation).count({ where: { updatedBy: userId } }),
      manager.getRepository(Payment).count({ where: { recordedByUserId: userId } }),
      manager.getRepository(ModuleFlag).count({ where: { updatedBy: userId } }),
    ]);
    return counts.reduce((sum, n) => sum + n, 0);
  }

  /** E-mail the temporary password; expose it in the response only when e-mailing failed. */
  private async credentialsResult(
    user: User,
    temporaryPassword: string,
    kind: "created" | "reset",
    actor: UserActor,
  ): Promise<UserCredentialsResult> {
    const emailed = await this.mailer.sendTemporaryPassword({
      to: user.email,
      name: user.name,
      temporaryPassword,
      kind,
    });
    // When the e-mail fails only a SUPER_ADMIN gets the password back: nobody else may
    // read another account's credentials (they ask a Super Admin to reset it instead).
    return !emailed && isSuperAdmin(actor.role)
      ? { user: toPublicUser(user), temporaryPassword, emailed }
      : { user: toPublicUser(user), emailed };
  }
}
