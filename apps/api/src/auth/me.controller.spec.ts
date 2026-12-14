import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";

const { changePassword } = vi.hoisted(() => ({
  changePassword: vi.fn(),
}));

vi.mock("./auth", () => ({
  auth: {
    api: {
      changePassword,
    },
  },
}));

vi.mock("better-auth/node", () => ({
  fromNodeHeaders: (headers: unknown) => headers,
}));

import { AVATAR_CLAIMED_MESSAGE, LAST_AUTH_METHOD_MESSAGE, MeController } from "./me.controller";

describe("MeController", () => {
  const users = {
    update: vi.fn().mockResolvedValue({}),
    findOne: vi.fn(),
    save: vi.fn(async (u: unknown) => u),
    exists: vi.fn().mockResolvedValue(false),
    manager: { findOne: vi.fn().mockResolvedValue(null) },
  };
  const accounts = {
    findOne: vi.fn(),
  };
  const passkeys = {
    count: vi.fn(),
    findOne: vi.fn(),
    save: vi.fn(async (p: unknown) => p),
    delete: vi.fn().mockResolvedValue({}),
  };
  const audit = {
    record: vi.fn().mockResolvedValue({}),
  };
  const media = {
    tryDeleteAvatar: vi.fn().mockResolvedValue(undefined),
  };
  const dataSource = {
    transaction: vi.fn(async (work: (m: unknown) => Promise<unknown>) => {
      const manager = {
        findOne: vi.fn(async (_entity: unknown, opts?: { where?: Record<string, unknown> }) => {
          const where = opts?.where ?? {};
          if ("providerId" in where) {
            return accounts.findOne({ where } as never);
          }
          if ("userId" in where && "id" in where) {
            return passkeys.findOne({ where } as never);
          }
          return { id: "u1" };
        }),
        count: vi.fn(async (_entity: unknown, opts?: unknown) => passkeys.count(opts as never)),
        delete: vi.fn(async (_entity: unknown, criteria: unknown) => passkeys.delete(criteria as never)),
      };
      return work(manager);
    }),
  };
  let controller: MeController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new MeController(
      users as never,
      accounts as never,
      passkeys as never,
      audit as never,
      media as never,
      dataSource as never,
    );
  });

  const user = { id: "u1", email: "admin@example.com", name: "Admin", role: "ADMIN" };
  const req = { headers: {} } as never;
  const strong = "MySecurePass12!";

  function mockRes() {
    return { append: vi.fn() };
  }

  it("rejects when new password equals current password before changePassword", async () => {
    const same = "SamePassword12!";
    const res = mockRes();
    await expect(
      controller.changePassword(user, { currentPassword: same, newPassword: same }, req, res as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(changePassword).not.toHaveBeenCalled();
    expect(res.append).not.toHaveBeenCalled();
  });

  it.each([
    "Password123!",
    "password123456",
    "123456789012",
    "qwertyuiopas",
    "adminadmin12",
  ])("rejects common weak password %s", async (weak) => {
    const res = mockRes();
    await expect(
      controller.changePassword(user, { currentPassword: strong, newPassword: weak }, req, res as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(changePassword).not.toHaveBeenCalled();
    expect(res.append).not.toHaveBeenCalled();
  });

  it("calls changePassword, forwards Set-Cookie, clears mustChangePassword and audits", async () => {
    const res = mockRes();
    changePassword.mockResolvedValue({
      headers: {
        getSetCookie: () => ["better-auth.session_token=new; Path=/; HttpOnly"],
        get: () => null,
      },
      response: { token: "new", user },
    });
    const body = await controller.changePassword(
      user,
      { currentPassword: strong, newPassword: "AnotherStrong1!" },
      req,
      res as never,
    );
    expect(changePassword).toHaveBeenCalledWith(
      expect.objectContaining({
        returnHeaders: true,
        body: expect.objectContaining({
          currentPassword: strong,
          newPassword: "AnotherStrong1!",
          revokeOtherSessions: true,
        }),
      }),
    );
    expect(res.append).toHaveBeenCalledWith(
      "Set-Cookie",
      "better-auth.session_token=new; Path=/; HttpOnly",
    );
    expect(users.update).toHaveBeenCalledWith(
      { id: "u1" },
      { mustChangePassword: false },
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PROFILE_PASSWORD_CHANGED", entityId: "u1" }),
    );
    expect(body).toEqual({ ok: true });
  });

  it("does not forward Set-Cookie when changePassword fails", async () => {
    const res = mockRes();
    changePassword.mockRejectedValue(new Error("invalid password"));
    await expect(
      controller.changePassword(
        user,
        { currentPassword: strong, newPassword: "AnotherStrong1!" },
        req,
        res as never,
      ),
    ).rejects.toThrow("invalid password");
    expect(res.append).not.toHaveBeenCalled();
    expect(users.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("getProfile returns the session user only", async () => {
    users.findOne.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      image: "avatars/a.jpg",
      updatedAt: new Date("2026-01-01"),
    });
    const profile = await controller.getProfile(user);
    expect(users.findOne).toHaveBeenCalledWith({ where: { id: "u1" } });
    expect(profile).toMatchObject({
      id: "u1",
      name: "Admin",
      image: "avatars/a.jpg",
    });
  });

  it("updateProfile renames and audits without touching another user id", async () => {
    users.findOne.mockResolvedValue({
      id: "u1",
      name: "Old",
      email: "admin@example.com",
      role: "EDITOR",
      image: null,
      updatedAt: new Date(),
    });
    const result = await controller.updateProfile(user, { name: "Novo Nome" });
    expect(users.save).toHaveBeenCalledWith(expect.objectContaining({ id: "u1", name: "Novo Nome" }));
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PROFILE_NAME_UPDATED", entityId: "u1" }),
    );
    expect(result.name).toBe("Novo Nome");
  });

  it("updateProfile rejects non-avatars media keys", async () => {
    users.findOne.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      image: null,
      updatedAt: new Date(),
    });
    await expect(
      controller.updateProfile(user, { image: "people/x.jpg" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it("updateProfile replaces avatar and deletes the previous avatars/ object", async () => {
    users.findOne.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      image: "avatars/old.jpg",
      updatedAt: new Date(),
    });
    users.exists.mockResolvedValue(false);
    await controller.updateProfile(user, { image: "avatars/new.jpg" });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PROFILE_AVATAR_UPDATED" }),
    );
    expect(media.tryDeleteAvatar).toHaveBeenCalledWith("avatars/old.jpg");
  });

  it("updateProfile rejects claiming another user's avatar key with 409", async () => {
    users.findOne.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      image: null,
      updatedAt: new Date(),
    });
    users.exists.mockResolvedValue(true);
    await expect(
      controller.updateProfile(user, { image: "avatars/stolen.jpg" }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      controller.updateProfile(user, { image: "avatars/stolen.jpg" }),
    ).rejects.toThrow(AVATAR_CLAIMED_MESSAGE);
    expect(users.save).not.toHaveBeenCalled();
    expect(media.tryDeleteAvatar).not.toHaveBeenCalled();
  });

  it("updateProfile does not delete a previous key still referenced by another user", async () => {
    users.findOne.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      image: "avatars/shared.jpg",
      updatedAt: new Date(),
    });
    // First exists() = claim check for the new key; second = still-referenced check for old key.
    users.exists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await controller.updateProfile(user, { image: "avatars/new.jpg" });
    expect(users.save).toHaveBeenCalledWith(
      expect.objectContaining({ image: "avatars/new.jpg" }),
    );
    expect(media.tryDeleteAvatar).not.toHaveBeenCalled();
  });

  it("updateProfile remove skips S3 delete when another user still references the key", async () => {
    users.findOne.mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      image: "avatars/shared.jpg",
      updatedAt: new Date(),
    });
    users.exists.mockResolvedValue(true);
    await controller.updateProfile(user, { image: null });
    expect(users.save).toHaveBeenCalledWith(expect.objectContaining({ image: null }));
    expect(media.tryDeleteAvatar).not.toHaveBeenCalled();
  });

  it("authMethods reports password, passkeys and the second factor state for the session user", async () => {
    accounts.findOne.mockResolvedValue({ id: "acc1" });
    passkeys.count.mockResolvedValue(2);
    users.findOne.mockResolvedValue({ id: "u1", role: "ADMIN", twoFactorEnabled: false });
    await expect(controller.authMethods(user, { session: { authMethod: "password" } } as never)).resolves.toEqual({
      hasPassword: true,
      passkeyCount: 2,
      twoFactorEnabled: false,
      twoFactorMethod: null,
      secondFactor: "setup",
    });
    expect(users.manager.findOne).not.toHaveBeenCalled();
    users.findOne.mockResolvedValue({ id: "u1", role: "ADMIN", twoFactorEnabled: true });
    await expect(controller.authMethods(user, { session: { authMethod: "second-factor" } } as never)).resolves.toMatchObject({
      twoFactorEnabled: true,
      secondFactor: null,
    });
    users.findOne.mockResolvedValue({ id: "u1", role: "ADMIN", twoFactorEnabled: true });
    await expect(controller.authMethods(user, {} as never)).resolves.toMatchObject({ secondFactor: "verify" });
    expect(accounts.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", providerId: "credential" } }),
    );
  });

  it("authMethods tells an authenticator app from a code by email", async () => {
    accounts.findOne.mockResolvedValue({ id: "acc1" });
    passkeys.count.mockResolvedValue(0);
    users.findOne.mockResolvedValue({ id: "u1", role: "COACH", twoFactorEnabled: true });
    users.manager.findOne.mockResolvedValueOnce({ id: "t1", verified: true });
    await expect(controller.authMethods(user, {} as never)).resolves.toMatchObject({ twoFactorMethod: "app" });
    users.manager.findOne.mockResolvedValueOnce({ id: "t1", verified: false });
    await expect(controller.authMethods(user, {} as never)).resolves.toMatchObject({ twoFactorMethod: "email" });
    users.manager.findOne.mockResolvedValueOnce(null);
    await expect(controller.authMethods(user, {} as never)).resolves.toMatchObject({ twoFactorMethod: "email" });
  });

  it("twoFactorDisabled records the audit only once the second factor is off", async () => {
    users.findOne.mockResolvedValue({ id: "u1", role: "COACH", twoFactorEnabled: true });
    await expect(controller.twoFactorDisabled(user)).rejects.toBeInstanceOf(ConflictException);
    expect(audit.record).not.toHaveBeenCalled();
    users.findOne.mockResolvedValue({ id: "u1", role: "COACH", twoFactorEnabled: false });
    await expect(controller.twoFactorDisabled(user)).resolves.toEqual({ ok: true });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PROFILE_TWO_FACTOR_DISABLED", entityId: "u1", actorUserId: "u1" }),
    );
  });

  it("deletePasskey refuses the last sign-in method when there is no password", async () => {
    passkeys.findOne.mockResolvedValue({ id: "pk1", userId: "u1", name: "Laptop" });
    accounts.findOne.mockResolvedValue(null);
    passkeys.count.mockResolvedValue(1);
    await expect(controller.deletePasskey(user, "pk1")).rejects.toBeInstanceOf(ConflictException);
    await expect(controller.deletePasskey(user, "pk1")).rejects.toThrow(LAST_AUTH_METHOD_MESSAGE);
    expect(passkeys.delete).not.toHaveBeenCalled();
  });

  it("deletePasskey removes a passkey owned by the session user", async () => {
    passkeys.findOne.mockResolvedValue({ id: "pk1", userId: "u1", name: "Laptop" });
    accounts.findOne.mockResolvedValue({ id: "acc" });
    passkeys.count.mockResolvedValue(1);
    await expect(controller.deletePasskey(user, "pk1")).resolves.toEqual({ ok: true });
    expect(passkeys.delete).toHaveBeenCalledWith({ id: "pk1", userId: "u1" });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PROFILE_PASSKEY_DELETED", entityId: "pk1" }),
    );
  });

  it("deletePasskey ignores passkeys that belong to another user", async () => {
    passkeys.findOne.mockResolvedValue(null);
    await expect(controller.deletePasskey(user, "foreign")).rejects.toBeInstanceOf(NotFoundException);
    expect(passkeys.delete).not.toHaveBeenCalled();
  });

  it("renamePasskey updates only the session user's passkey", async () => {
    passkeys.findOne.mockResolvedValue({
      id: "pk1",
      userId: "u1",
      name: "Old",
      deviceType: "platform",
      createdAt: null,
    });
    const result = await controller.renamePasskey(user, "pk1", { name: "Novo" });
    expect(result.name).toBe("Novo");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PROFILE_PASSKEY_RENAMED" }),
    );
  });

  it("passkeyRegistered audits an owned passkey", async () => {
    passkeys.findOne.mockResolvedValue({ id: "pk1", userId: "u1", name: "Laptop" });
    await expect(
      controller.passkeyRegistered(user, { id: "pk1", name: "Portátil" }),
    ).resolves.toEqual({ ok: true });
    expect(passkeys.findOne).toHaveBeenCalledWith({ where: { id: "pk1", userId: "u1" } });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "PROFILE_PASSKEY_ADDED",
        entityId: "pk1",
        metadata: { name: "Portátil" },
      }),
    );
  });

  it("passkeyRegistered 404s for a foreign or missing passkey", async () => {
    passkeys.findOne.mockResolvedValue(null);
    await expect(
      controller.passkeyRegistered(user, { id: "foreign" }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(audit.record).not.toHaveBeenCalled();
  });
});
