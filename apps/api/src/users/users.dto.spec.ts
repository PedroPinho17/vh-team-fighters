import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UserRole } from "@vh/database";
import { CreateUserDto, UpdateUserDto, toPublicUser } from "./users.dto";

async function errorsOf(Cls: new () => object, plain: Record<string, unknown>) {
  return validate(plainToInstance(Cls, plain));
}

describe("CreateUserDto", () => {
  const valid = { name: "Ana Silva", email: "ana@clube.pt", role: "EDITOR" };

  it("accepts a valid payload", async () => {
    expect(await errorsOf(CreateUserDto, valid)).toHaveLength(0);
  });

  it.each(["SUPER_ADMIN", "ADMIN", "EDITOR", "NONE"])("accepts role %s", async (role) => {
    expect(await errorsOf(CreateUserDto, { ...valid, role })).toHaveLength(0);
  });

  it("rejects an unknown role", async () => {
    expect(await errorsOf(CreateUserDto, { ...valid, role: "ROOT" })).not.toHaveLength(0);
  });

  it("rejects a missing role, name or e-mail", async () => {
    expect(await errorsOf(CreateUserDto, { name: "A", email: "a@b.pt" })).not.toHaveLength(0);
    expect(await errorsOf(CreateUserDto, { email: "a@b.pt", role: "NONE" })).not.toHaveLength(0);
    expect(await errorsOf(CreateUserDto, { name: "A", role: "NONE" })).not.toHaveLength(0);
  });

  it("rejects an invalid e-mail and a blank / over-long name", async () => {
    expect(await errorsOf(CreateUserDto, { ...valid, email: "not-an-email" })).not.toHaveLength(0);
    expect(await errorsOf(CreateUserDto, { ...valid, name: "   " })).not.toHaveLength(0);
    expect(await errorsOf(CreateUserDto, { ...valid, name: "x".repeat(121) })).not.toHaveLength(0);
  });

  it("trims the name and lower-cases the e-mail", () => {
    const dto = plainToInstance(CreateUserDto, { ...valid, name: "  Ana  ", email: " ANA@Clube.PT " });
    expect(dto.name).toBe("Ana");
    expect(dto.email).toBe("ana@clube.pt");
  });
});

describe("UpdateUserDto", () => {
  it("accepts an empty body and each optional field", async () => {
    expect(await errorsOf(UpdateUserDto, {})).toHaveLength(0);
    expect(await errorsOf(UpdateUserDto, { name: "Novo" })).toHaveLength(0);
    expect(await errorsOf(UpdateUserDto, { role: "ADMIN" })).toHaveLength(0);
    expect(await errorsOf(UpdateUserDto, { active: false })).toHaveLength(0);
  });

  it("rejects a bad role, a non-boolean active and a blank name", async () => {
    expect(await errorsOf(UpdateUserDto, { role: "GOD" })).not.toHaveLength(0);
    expect(await errorsOf(UpdateUserDto, { active: "yes" })).not.toHaveLength(0);
    expect(await errorsOf(UpdateUserDto, { name: "" })).not.toHaveLength(0);
  });
});

describe("toPublicUser", () => {
  it("exposes only public fields and treats a missing active as true", () => {
    const now = new Date();
    const out = toPublicUser({
      id: "u1",
      name: "Ana",
      email: "ana@clube.pt",
      emailVerified: true,
      image: null,
      role: UserRole.ADMIN,
      mustChangePassword: true,
      createdAt: now,
      updatedAt: now,
      password: "secret-hash",
      accounts: [{ password: "secret-hash" }],
    } as never);
    expect(Object.keys(out).sort()).toEqual(
      ["active", "createdAt", "email", "emailVerified", "id", "mustChangePassword", "name", "role", "twoFactorEnabled", "updatedAt"].sort(),
    );
    expect(out.active).toBe(true);
    expect(JSON.stringify(out)).not.toContain("secret-hash");
  });
});
