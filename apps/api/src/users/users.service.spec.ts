import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  Account,
  AuditLog,
  ContentTranslation,
  ModuleFlag,
  Passkey,
  Payment,
  Session,
  TwoFactor,
  User,
  UserRole,
} from "@vh/database";
import { mockQb } from "../testing/query-builder.mock";

const { hashPassword } = vi.hoisted(() => ({
  hashPassword: vi.fn(async (password: string) => `hash(${password})`),
}));

vi.mock("better-auth/crypto", () => ({ hashPassword }));

import { UsersService, USER_MESSAGES, REMOVED_USER_NAME, anonymisedEmail } from "./users.service";

function userRow(over: Partial<User> = {}): User {
  return {
    id: "u1",
    name: "Ana Silva",
    email: "ana@clube.pt",
    emailVerified: true,
    image: null,
    role: UserRole.ADMIN,
    mustChangePassword: false,
    active: true,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-01T10:00:00Z"),
    ...over,
  } as User;
}

const ACTOR = { id: "root", role: "SUPER_ADMIN" };

describe("UsersService", () => {
  const users = {
    findOne: vi.fn(),
    count: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const txUsers = {
    create: vi.fn((x: object) => ({ ...x })),
    save: vi.fn(async (x: object) => ({ id: "new-id", createdAt: new Date(), updatedAt: new Date(), ...x })),
    delete: vi.fn(async () => ({ affected: 1 })),
    findOne: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  /** Active SUPER_ADMIN rows returned under the FOR UPDATE lock (default: two → demotion allowed). */
  let lockedSuperAdmins: User[] = [
    userRow({ id: "root", role: UserRole.SUPER_ADMIN }),
    userRow({ id: "other", role: UserRole.SUPER_ADMIN }),
  ];
  const txAccounts = {
    create: vi.fn((x: object) => ({ ...x })),
    save: vi.fn(async (x: object) => x),
    findOne: vi.fn(),
    delete: vi.fn(async () => ({ affected: 1 })),
  };
  const txSessions = { delete: vi.fn(async () => ({ affected: 1 })) };
  const txPasskeys = { delete: vi.fn(async () => ({ affected: 1 })) };
  const txTwoFactor = { delete: vi.fn(async () => ({ affected: 1 })) };
  const counts = {
    audit: vi.fn(),
    translations: vi.fn(),
    payments: vi.fn(),
    flags: vi.fn(),
  };
  const manager = {
    getRepository: vi.fn((entity: unknown) => {
      switch (entity) {
        case User:
          return txUsers;
        case Account:
          return txAccounts;
        case Session:
          return txSessions;
        case TwoFactor:
          return txTwoFactor;
        case Passkey:
          return txPasskeys;
        case AuditLog:
          return { count: counts.audit };
        case ContentTranslation:
          return { count: counts.translations };
        case Payment:
          return { count: counts.payments };
        case ModuleFlag:
          return { count: counts.flags };
        default:
          return undefined;
      }
    }),
  };
  const dataSource = { transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(manager)) };
  const audit = { record: vi.fn(async () => undefined) };
  const mailer = { sendTemporaryPassword: vi.fn(async () => false) };
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    users.findOne.mockReset();
    users.count.mockReset();
    txAccounts.findOne.mockReset();
    lockedSuperAdmins = [
      userRow({ id: "root", role: UserRole.SUPER_ADMIN }),
      userRow({ id: "other", role: UserRole.SUPER_ADMIN }),
    ];
    txUsers.createQueryBuilder.mockImplementation(() =>
      mockQb({ getMany: lockedSuperAdmins }),
    );
    dataSource.transaction.mockImplementation(async (cb: (m: unknown) => unknown) => cb(manager));
    for (const c of Object.values(counts)) c.mockResolvedValue(0);
    mailer.sendTemporaryPassword.mockResolvedValue(false);
    service = new UsersService(users as never, dataSource as never, audit as never, mailer as never);
  });

  describe("create", () => {
    it("creates a verified user with mustChangePassword, a hashed credential account and an audit row", async () => {
      users.findOne.mockResolvedValue(null);
      const result = await service.create(
        { name: " Rui Costa ", email: "Rui@Clube.PT", role: UserRole.EDITOR },
        ACTOR,
      );

      const temporary = result.temporaryPassword!;
      expect(temporary.length).toBeGreaterThanOrEqual(12);
      expect(hashPassword).toHaveBeenCalledWith(temporary);
      expect(txUsers.create).toHaveBeenCalledWith({
        name: "Rui Costa",
        email: "rui@clube.pt",
        emailVerified: true,
        role: UserRole.EDITOR,
        mustChangePassword: true,
        active: true,
      });
      expect(txAccounts.create).toHaveBeenCalledWith({
        userId: "new-id",
        accountId: "new-id",
        providerId: "credential",
        password: `hash(${temporary})`,
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "USER_CREATED",
          entityType: "User",
          entityId: "new-id",
          actorUserId: "root",
        }),
        manager,
      );
      expect(result.emailed).toBe(false);
      expect(result.user).toMatchObject({ email: "rui@clube.pt", role: UserRole.EDITOR, active: true });
      expect(JSON.stringify(result.user)).not.toContain("hash(");
    });

    it("never puts the password in the audit metadata", async () => {
      users.findOne.mockResolvedValue(null);
      const result = await service.create({ name: "A B", email: "ab@x.pt", role: UserRole.ADMIN }, ACTOR);
      const calls = audit.record.mock.calls as unknown as Array<[unknown]>;
      expect(JSON.stringify(calls)).not.toContain(result.temporaryPassword!);
    });

    it("omits temporaryPassword when the e-mail was sent", async () => {
      users.findOne.mockResolvedValue(null);
      mailer.sendTemporaryPassword.mockResolvedValue(true);
      const result = await service.create({ name: "A B", email: "ab@x.pt", role: UserRole.ADMIN }, ACTOR);
      expect(result.emailed).toBe(true);
      expect(result).not.toHaveProperty("temporaryPassword");
      expect(mailer.sendTemporaryPassword).toHaveBeenCalledWith(
        expect.objectContaining({ to: "ab@x.pt", kind: "created" }),
      );
    });

    it("rejects an e-mail that is already registered", async () => {
      users.findOne.mockResolvedValue(userRow());
      await expect(
        service.create({ name: "Ana", email: "ana@clube.pt", role: UserRole.ADMIN }, ACTOR),
      ).rejects.toThrow(USER_MESSAGES.emailTaken);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe("role assignment: same level or below (F12)", () => {
    const ALL = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.PRESIDENT, UserRole.EDITOR, UserRole.NONE];
    const MAY_ASSIGN: Record<string, UserRole[]> = {
      SUPER_ADMIN: ALL,
      ADMIN: [UserRole.ADMIN, UserRole.PRESIDENT, UserRole.EDITOR, UserRole.NONE],
      PRESIDENT: [UserRole.ADMIN, UserRole.PRESIDENT, UserRole.EDITOR, UserRole.NONE],
    };

    for (const [actorRole, allowed] of Object.entries(MAY_ASSIGN)) {
      for (const role of ALL) {
        const ok = allowed.includes(role);
        it(`${actorRole} creates ${role}: ${ok ? "allowed" : "403"}`, async () => {
          users.findOne.mockResolvedValue(null);
          const call = service.create(
            { name: "Nova Conta", email: "nova@clube.pt", role },
            { id: "actor", role: actorRole },
          );
          if (ok) {
            await expect(call).resolves.toMatchObject({ user: { role } });
          } else {
            await expect(call).rejects.toThrow(USER_MESSAGES.cannotAssignSuperAdmin);
            expect(dataSource.transaction).not.toHaveBeenCalled();
          }
        });
      }
    }

    it("ADMIN promotes an EDITOR to ADMIN or PRESIDENT (same level)", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "e1", role: UserRole.EDITOR }));
      await expect(
        service.update("e1", { role: UserRole.ADMIN }, { id: "a1", role: UserRole.ADMIN }),
      ).resolves.toMatchObject({ role: UserRole.ADMIN });
      users.findOne.mockResolvedValue(userRow({ id: "e1", role: UserRole.EDITOR }));
      await expect(
        service.update("e1", { role: UserRole.PRESIDENT }, { id: "a1", role: UserRole.ADMIN }),
      ).resolves.toMatchObject({ role: UserRole.PRESIDENT });
    });

    it("ADMIN cannot promote anyone to SUPER_ADMIN", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "e1", role: UserRole.EDITOR }));
      await expect(
        service.update("e1", { role: UserRole.SUPER_ADMIN }, { id: "a1", role: UserRole.ADMIN }),
      ).rejects.toThrow(USER_MESSAGES.cannotAssignSuperAdmin);
    });

    it("an account without Utilizadores (EDITOR, NONE) assigns nothing", async () => {
      for (const actorRole of [UserRole.EDITOR, UserRole.NONE]) {
        users.findOne.mockResolvedValue(null);
        await expect(
          service.create({ name: "Nova", email: "n@clube.pt", role: UserRole.NONE }, { id: "x", role: actorRole }),
        ).rejects.toThrow(USER_MESSAGES.cannotManageUsers);
      }
    });
  });

  describe("update", () => {
    it("changes the role and audits the diff", async () => {
      users.findOne.mockResolvedValue(userRow({ role: UserRole.EDITOR }));
      const result = await service.update("u1", { role: UserRole.ADMIN }, ACTOR);
      expect(result.role).toBe(UserRole.ADMIN);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "USER_UPDATED",
          metadata: { changes: { role: { from: UserRole.EDITOR, to: UserRole.ADMIN } } },
        }),
        manager,
      );
      expect(txSessions.delete).toHaveBeenCalledWith({ userId: "u1" });
    });

    it("deactivating revokes the user's sessions", async () => {
      users.findOne.mockResolvedValue(userRow());
      const result = await service.update("u1", { active: false }, ACTOR);
      expect(result.active).toBe(false);
      expect(txSessions.delete).toHaveBeenCalledWith({ userId: "u1" });
    });

    it("is a no-op (no write, no audit) when nothing changes", async () => {
      users.findOne.mockResolvedValue(userRow());
      await service.update("u1", { name: "Ana Silva", role: UserRole.ADMIN, active: true }, ACTOR);
      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("blocks demoting yourself", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "root", role: UserRole.SUPER_ADMIN }));
      await expect(service.update("root", { role: UserRole.ADMIN }, ACTOR)).rejects.toThrow(
        USER_MESSAGES.selfDemote,
      );
      expect(txUsers.save).not.toHaveBeenCalled();
    });

    it("blocks deactivating yourself", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "root", role: UserRole.SUPER_ADMIN }));
      await expect(service.update("root", { active: false }, ACTOR)).rejects.toThrow(
        USER_MESSAGES.selfDeactivate,
      );
    });

    it("lets you rename yourself", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "root", role: UserRole.SUPER_ADMIN }));
      const result = await service.update("root", { name: "Novo Nome" }, ACTOR);
      expect(result.name).toBe("Novo Nome");
      expect(txUsers.createQueryBuilder).not.toHaveBeenCalled();
    });

    it("blocks demoting the last active SUPER_ADMIN (lock + count in the transaction)", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "other", role: UserRole.SUPER_ADMIN }));
      lockedSuperAdmins = [userRow({ id: "other", role: UserRole.SUPER_ADMIN })];
      await expect(service.update("other", { role: UserRole.EDITOR }, ACTOR)).rejects.toThrow(
        USER_MESSAGES.lastSuperAdminDemote,
      );
      const qb = txUsers.createQueryBuilder.mock.results[0]?.value;
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
      expect(qb.where).toHaveBeenCalledWith("u.role = :role", { role: UserRole.SUPER_ADMIN });
      expect(qb.andWhere).toHaveBeenCalledWith("u.active = :active", { active: true });
      expect(txUsers.save).not.toHaveBeenCalled();
    });

    it("blocks deactivating the last active SUPER_ADMIN", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "other", role: UserRole.SUPER_ADMIN }));
      lockedSuperAdmins = [userRow({ id: "other", role: UserRole.SUPER_ADMIN })];
      await expect(service.update("other", { active: false }, ACTOR)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it("allows demoting a SUPER_ADMIN when another active one exists", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "other", role: UserRole.SUPER_ADMIN }));
      const result = await service.update("other", { role: UserRole.ADMIN }, ACTOR);
      expect(result.role).toBe(UserRole.ADMIN);
      expect(txUsers.createQueryBuilder).toHaveBeenCalled();
    });

    it("keeps ≥1 active SUPER_ADMIN when two concurrent demotions race (second gets 409)", async () => {
      const activeIds = new Set(["sa1", "sa2"]);
      let lockChain = Promise.resolve();

      dataSource.transaction.mockImplementation(async (cb: (m: unknown) => unknown) => {
        const prev = lockChain;
        let release!: () => void;
        lockChain = new Promise<void>((resolve) => {
          release = resolve;
        });
        await prev;
        try {
          const lockedQb = mockQb({
            getMany: [...activeIds].map((id) => userRow({ id, role: UserRole.SUPER_ADMIN })),
          });
          const repo = {
            createQueryBuilder: vi.fn(() => lockedQb),
            save: vi.fn(async (row: User) => {
              if (row.role !== UserRole.SUPER_ADMIN) activeIds.delete(row.id);
              if (row.active === false) activeIds.delete(row.id);
              return row;
            }),
            delete: vi.fn(async () => ({ affected: 1 })),
          };
          const txManager = {
            getRepository: vi.fn((entity: unknown) => {
              if (entity === User) return repo;
              if (entity === Session) return txSessions;
              if (entity === Account) return txAccounts;
              if (entity === Passkey) return txPasskeys;
              if (entity === AuditLog) return { count: counts.audit };
              if (entity === ContentTranslation) return { count: counts.translations };
              if (entity === Payment) return { count: counts.payments };
              if (entity === ModuleFlag) return { count: counts.flags };
              return undefined;
            }),
          };
          return await cb(txManager);
        } finally {
          release();
        }
      });

      users.findOne.mockImplementation(async ({ where: { id } }: { where: { id: string } }) =>
        userRow({ id, role: UserRole.SUPER_ADMIN }),
      );

      const [first, second] = await Promise.allSettled([
        service.update("sa2", { role: UserRole.ADMIN }, { id: "sa1", role: UserRole.SUPER_ADMIN }),
        service.update("sa1", { role: UserRole.ADMIN }, { id: "sa2", role: UserRole.SUPER_ADMIN }),
      ]);

      const fulfilled = [first, second].filter((r) => r.status === "fulfilled");
      const rejected = [first, second].filter((r) => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
      expect((rejected[0] as PromiseRejectedResult).reason.message).toBe(
        USER_MESSAGES.lastSuperAdminDemote,
      );
      expect(activeIds.size).toBe(1);
    });

    it("refuses to edit an anonymised account", async () => {
      users.findOne.mockResolvedValue(userRow({ email: anonymisedEmail("u1"), active: false }));
      await expect(service.update("u1", { active: true }, ACTOR)).rejects.toThrow(
        USER_MESSAGES.removedAccount,
      );
    });

    it("404s for an unknown user", async () => {
      users.findOne.mockResolvedValue(null);
      await expect(service.update("nope", { name: "X" }, ACTOR)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe("remove", () => {
    it("blocks deleting yourself (before any lookup)", async () => {
      await expect(service.remove("root", ACTOR)).rejects.toThrow(USER_MESSAGES.selfDelete);
      expect(users.findOne).not.toHaveBeenCalled();
    });

    it("blocks deleting the last active SUPER_ADMIN inside the transaction", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "other", role: UserRole.SUPER_ADMIN }));
      lockedSuperAdmins = [userRow({ id: "other", role: UserRole.SUPER_ADMIN })];
      await expect(service.remove("other", ACTOR)).rejects.toThrow(USER_MESSAGES.lastSuperAdminDelete);
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(txUsers.delete).not.toHaveBeenCalled();
      const qb = txUsers.createQueryBuilder.mock.results[0]?.value;
      expect(qb.setLock).toHaveBeenCalledWith("pessimistic_write");
    });

    it("hard-deletes a user without dependencies and audits USER_DELETED", async () => {
      users.findOne.mockResolvedValue(userRow());
      const result = await service.remove("u1", ACTOR);
      expect(result).toEqual({ deleted: true });
      expect(txUsers.delete).toHaveBeenCalledWith({ id: "u1" });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "USER_DELETED", entityId: "u1" }),
        manager,
      );
    });

    it("can hard-delete a deactivated SUPER_ADMIN even when it is the only active count", async () => {
      users.findOne.mockResolvedValue(userRow({ role: UserRole.SUPER_ADMIN, active: false }));
      const result = await service.remove("u1", ACTOR);
      expect(result).toEqual({ deleted: true });
      expect(txUsers.createQueryBuilder).not.toHaveBeenCalled();
    });

    it.each([
      ["audit", () => counts.audit],
      ["translations", () => counts.translations],
      ["payments", () => counts.payments],
      ["module flags", () => counts.flags],
    ])("deactivates and anonymises instead of deleting when %s reference the user", async (_label, pick) => {
      pick().mockResolvedValue(3);
      const row = userRow({ role: UserRole.ADMIN });
      users.findOne.mockResolvedValue(row);

      const result = await service.remove("u1", ACTOR);

      expect(result).toMatchObject({ deactivated: true, reason: USER_MESSAGES.deactivatedReason });
      expect(txUsers.delete).not.toHaveBeenCalled();
      expect(txUsers.save).toHaveBeenCalledWith(
        expect.objectContaining({
          active: false,
          name: REMOVED_USER_NAME,
          email: "deleted-u1@invalid.local",
          role: UserRole.NONE,
          mustChangePassword: true,
        }),
      );
      expect(txSessions.delete).toHaveBeenCalledWith({ userId: "u1" });
      expect(txPasskeys.delete).toHaveBeenCalledWith({ userId: "u1" });
      expect(txAccounts.delete).toHaveBeenCalledWith({ userId: "u1" });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "USER_DEACTIVATED", entityId: "u1" }),
        manager,
      );
    });

    it("404s for an unknown user", async () => {
      users.findOne.mockResolvedValue(null);
      await expect(service.remove("nope", ACTOR)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("resetPassword", () => {
    it("hashes a new temporary password, forces a change, revokes sessions and audits", async () => {
      users.findOne.mockResolvedValue(userRow());
      txAccounts.findOne.mockResolvedValue({ userId: "u1", providerId: "credential", password: "old" });
      const result = await service.resetPassword("u1", ACTOR);

      expect(hashPassword).toHaveBeenCalledWith(result.temporaryPassword);
      expect(txAccounts.save).toHaveBeenCalledWith(
        expect.objectContaining({ password: `hash(${result.temporaryPassword})`, accountId: "u1" }),
      );
      expect(txUsers.save).toHaveBeenCalledWith(expect.objectContaining({ mustChangePassword: true }));
      expect(txSessions.delete).toHaveBeenCalledWith({ userId: "u1" });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "USER_PASSWORD_RESET", entityId: "u1" }),
        manager,
      );
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain(result.temporaryPassword!);
    });

    it("creates the credential account when the user has none", async () => {
      users.findOne.mockResolvedValue(userRow());
      txAccounts.findOne.mockResolvedValue(null);
      await service.resetPassword("u1", ACTOR);
      expect(txAccounts.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "u1", accountId: "u1", providerId: "credential" }),
      );
    });

    it("does not return the password when it was e-mailed", async () => {
      users.findOne.mockResolvedValue(userRow());
      txAccounts.findOne.mockResolvedValue(null);
      mailer.sendTemporaryPassword.mockResolvedValue(true);
      const result = await service.resetPassword("u1", ACTOR);
      expect(result).toMatchObject({ emailed: true });
      expect(result).not.toHaveProperty("temporaryPassword");
    });

    it("refuses an anonymised account", async () => {
      users.findOne.mockResolvedValue(userRow({ email: anonymisedEmail("u1") }));
      await expect(service.resetPassword("u1", ACTOR)).rejects.toThrow(USER_MESSAGES.removedAccount);
    });
  });

  describe("resetTwoFactor", () => {
    it("removes the TOTP, clears the flag, ends the sessions and audits", async () => {
      users.findOne.mockResolvedValue(userRow({ twoFactorEnabled: true }));
      const result = await service.resetTwoFactor("u1", ACTOR);
      expect(txTwoFactor.delete).toHaveBeenCalledWith({ userId: "u1" });
      expect(txUsers.save).toHaveBeenCalledWith(expect.objectContaining({ twoFactorEnabled: false }));
      expect(txSessions.delete).toHaveBeenCalledWith({ userId: "u1" });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: "USER_TWO_FACTOR_RESET", entityId: "u1", actorUserId: "root" }),
        manager,
      );
      expect(result.twoFactorEnabled).toBe(false);
    });

    it("only a Super Admin, never on their own account", async () => {
      await expect(service.resetTwoFactor("u1", { id: "a1", role: "ADMIN" })).rejects.toThrow(
        USER_MESSAGES.twoFactorResetSuperAdminOnly,
      );
      await expect(service.resetTwoFactor("root", ACTOR)).rejects.toThrow(USER_MESSAGES.twoFactorResetSelf);
      expect(txTwoFactor.delete).not.toHaveBeenCalled();
    });

    it("refuses an account without a second factor and an anonymised one", async () => {
      users.findOne.mockResolvedValue(userRow({ twoFactorEnabled: false }));
      txTwoFactor.delete.mockResolvedValueOnce({ affected: 0 });
      await expect(service.resetTwoFactor("u1", ACTOR)).rejects.toBeInstanceOf(ConflictException);
      expect(audit.record).not.toHaveBeenCalled();
      users.findOne.mockResolvedValue(userRow({ email: anonymisedEmail("u1") }));
      await expect(service.resetTwoFactor("u1", ACTOR)).rejects.toThrow(USER_MESSAGES.removedAccount);
    });
  });

  describe("list / get", () => {
    it("lists with search, role and active filters and public fields only", async () => {
      const qb = mockQb({ getManyAndCount: [[userRow()], 1] });
      users.createQueryBuilder.mockReturnValue(qb);
      const result = await service.list({ q: "an_a", role: "ADMIN", active: "true", page: "2", limit: "10" });
      expect(result).toMatchObject({ total: 1, page: 2, limit: 10 });
      expect(Object.keys(result.items[0]!)).not.toContain("password");
      expect(qb.andWhere).toHaveBeenCalledWith(expect.stringContaining("ILIKE"), { q: "%an\\_a%" });
      expect(qb.andWhere).toHaveBeenCalledWith("u.role = :role", { role: "ADMIN" });
      expect(qb.andWhere).toHaveBeenCalledWith("u.active = :active", { active: true });
      expect(qb.skip).toHaveBeenCalledWith(10);
      expect(qb.take).toHaveBeenCalledWith(10);
    });

    it("rejects an unknown role filter", async () => {
      users.createQueryBuilder.mockReturnValue(mockQb());
      await expect(service.list({ role: "ROOT" })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("get returns the public user or 404", async () => {
      users.findOne.mockResolvedValueOnce(userRow());
      await expect(service.get("u1")).resolves.toMatchObject({ id: "u1", email: "ana@clube.pt" });
      users.findOne.mockResolvedValueOnce(null);
      await expect(service.get("x")).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("role policy", () => {
    it("ADMIN cannot create SUPER_ADMIN", async () => {
      users.findOne.mockResolvedValue(null);
      await expect(
        service.create(
          { name: "X", email: "x@clube.pt", role: UserRole.SUPER_ADMIN },
          { id: "a1", role: UserRole.ADMIN },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("ADMIN cannot modify a SUPER_ADMIN", async () => {
      users.findOne.mockResolvedValue(userRow({ role: UserRole.SUPER_ADMIN }));
      await expect(
        service.update("u1", { name: "Novo" }, { id: "a1", role: UserRole.ADMIN }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("rejects a second PRESIDENT with 409", async () => {
      users.findOne.mockResolvedValue(null);
      txUsers.findOne.mockResolvedValue(userRow({ id: "pres", name: "João", role: UserRole.PRESIDENT }));
      await expect(
        service.create(
          { name: "Maria", email: "m@clube.pt", role: UserRole.PRESIDENT },
          ACTOR,
        ),
      ).rejects.toThrow(/Já existe um Presidente/);
    });

    it("revokes sessions when the role changes", async () => {
      users.findOne.mockResolvedValue(userRow({ role: UserRole.EDITOR }));
      txUsers.findOne.mockResolvedValue(null);
      await service.update("u1", { role: UserRole.ADMIN }, ACTOR);
      expect(txSessions.delete).toHaveBeenCalledWith({ userId: "u1" });
    });

    it("user cannot change own role", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "a1", role: UserRole.ADMIN }));
      await expect(
        service.update("a1", { role: UserRole.EDITOR }, { id: "a1", role: UserRole.ADMIN }),
      ).rejects.toThrow(USER_MESSAGES.selfRoleChange);
    });
  });

  describe("rank hierarchy (lateral escalation)", () => {
    const ADMIN_ACTOR = { id: "a1", role: UserRole.ADMIN };
    const PRESIDENT_ACTOR = { id: "p1", role: UserRole.PRESIDENT };

    type Op = "update" | "deactivate" | "remove" | "resetPassword";
    const ops: Array<[Op, (actor: { id: string; role: string }) => Promise<unknown>]> = [
      ["update", (actor) => service.update("u1", { name: "Novo" }, actor)],
      ["deactivate", (actor) => service.update("u1", { active: false }, actor)],
      ["remove", (actor) => service.remove("u1", actor)],
      ["resetPassword", (actor) => service.resetPassword("u1", actor)],
    ];

    const denied: Array<[string, { id: string; role: string }, UserRole]> = [
      ["ADMIN → PRESIDENT", ADMIN_ACTOR, UserRole.PRESIDENT],
      ["ADMIN → another ADMIN", ADMIN_ACTOR, UserRole.ADMIN],
      ["PRESIDENT → ADMIN", PRESIDENT_ACTOR, UserRole.ADMIN],
    ];
    for (const [label, actor, targetRole] of denied) {
      for (const [op, run] of ops) {
        it(`${label}: ${op} is forbidden and writes nothing`, async () => {
          users.findOne.mockResolvedValue(userRow({ role: targetRole }));
          await expect(run(actor)).rejects.toThrow(USER_MESSAGES.cannotManagePeer);
          expect(dataSource.transaction).not.toHaveBeenCalled();
          expect(mailer.sendTemporaryPassword).not.toHaveBeenCalled();
        });
      }
    }

    it("ADMIN still manages lower ranks (EDITOR, NONE)", async () => {
      users.findOne.mockResolvedValue(userRow({ role: UserRole.EDITOR }));
      await expect(service.update("u1", { name: "Novo" }, ADMIN_ACTOR)).resolves.toMatchObject({
        name: "Novo",
      });
      users.findOne.mockResolvedValue(userRow({ role: UserRole.NONE }));
      txAccounts.findOne.mockResolvedValue(null);
      await expect(service.resetPassword("u1", ADMIN_ACTOR)).resolves.toMatchObject({ emailed: false });
    });

    it("SUPER_ADMIN may manage ADMIN and PRESIDENT", async () => {
      users.findOne.mockResolvedValue(userRow({ role: UserRole.PRESIDENT }));
      await expect(service.update("u1", { name: "Novo" }, ACTOR)).resolves.toMatchObject({ name: "Novo" });
      users.findOne.mockResolvedValue(userRow({ role: UserRole.ADMIN }));
      txAccounts.findOne.mockResolvedValue(null);
      await expect(service.resetPassword("u1", ACTOR)).resolves.toHaveProperty("temporaryPassword");
    });

    it("an ADMIN cannot reset their own password through the users admin", async () => {
      users.findOne.mockResolvedValue(userRow({ id: "a1", role: UserRole.ADMIN }));
      await expect(service.resetPassword("a1", ADMIN_ACTOR)).rejects.toThrow(
        USER_MESSAGES.cannotManagePeer,
      );
    });
  });

  describe("temporary password fallback (SMTP down)", () => {
    beforeEach(() => {
      mailer.sendTemporaryPassword.mockResolvedValue(false);
      txAccounts.findOne.mockResolvedValue(null);
    });

    it("is returned to a SUPER_ADMIN on reset and on create", async () => {
      users.findOne.mockResolvedValue(userRow({ role: UserRole.EDITOR }));
      const reset = await service.resetPassword("u1", ACTOR);
      expect(reset).toMatchObject({ emailed: false });
      expect(reset.temporaryPassword).toEqual(expect.any(String));

      users.findOne.mockResolvedValue(null);
      const created = await service.create({ name: "A B", email: "ab@x.pt", role: UserRole.EDITOR }, ACTOR);
      expect(created.temporaryPassword).toEqual(expect.any(String));
    });

    for (const role of [UserRole.ADMIN, UserRole.PRESIDENT]) {
      it(`is withheld from ${role} on reset and on create (password still changed)`, async () => {
        const actor = { id: "x1", role };
        users.findOne.mockResolvedValue(userRow({ role: UserRole.EDITOR }));
        const reset = await service.resetPassword("u1", actor);
        expect(reset).toMatchObject({ emailed: false });
        expect(reset).not.toHaveProperty("temporaryPassword");
        expect(txUsers.save).toHaveBeenCalledWith(expect.objectContaining({ mustChangePassword: true }));

        users.findOne.mockResolvedValue(null);
        const created = await service.create({ name: "A B", email: "ab@x.pt", role: UserRole.EDITOR }, actor);
        expect(created).toMatchObject({ emailed: false });
        expect(created).not.toHaveProperty("temporaryPassword");
      });
    }
  });
});
