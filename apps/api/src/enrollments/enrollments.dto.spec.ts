import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AdminCreateEnrollmentDto, AdminUpdateEnrollmentDto } from "./enrollments.dto";

const validCreate = { name: "Ana Silva", email: "ana@example.com", privacyConsent: true };

async function errorsFor<T extends object>(cls: new () => T, body: unknown) {
  const errors = await validate(plainToInstance(cls, body));
  return errors.map((e) => e.property);
}

describe("AdminCreateEnrollmentDto", () => {
  it("accepts a minimal valid body", async () => {
    expect(await errorsFor(AdminCreateEnrollmentDto, validCreate)).toEqual([]);
  });

  it("accepts optional phone and message", async () => {
    expect(
      await errorsFor(AdminCreateEnrollmentDto, {
        ...validCreate,
        phone: "910000000",
        message: "Notas internas",
      }),
    ).toEqual([]);
  });

  it("requires privacyConsent to be true", async () => {
    expect(
      await errorsFor(AdminCreateEnrollmentDto, { ...validCreate, privacyConsent: false }),
    ).toContain("privacyConsent");
    expect(
      await errorsFor(AdminCreateEnrollmentDto, { name: "Ana", email: "a@example.com" }),
    ).toContain("privacyConsent");
  });

  it("rejects short name and invalid email", async () => {
    expect(await errorsFor(AdminCreateEnrollmentDto, { ...validCreate, name: "A" })).toContain(
      "name",
    );
    expect(
      await errorsFor(AdminCreateEnrollmentDto, { ...validCreate, email: "not-an-email" }),
    ).toContain("email");
  });

  it("rejects over-long phone and message", async () => {
    const errs = await errorsFor(AdminCreateEnrollmentDto, {
      ...validCreate,
      phone: "1".repeat(41),
      message: "m".repeat(2001),
    });
    expect(errs).toEqual(expect.arrayContaining(["phone", "message"]));
  });

  it("declares no honeypot `website` property (rejected by forbidNonWhitelisted)", async () => {
    const errors = await validate(
      plainToInstance(AdminCreateEnrollmentDto, { ...validCreate, website: "x" }),
      { whitelist: true, forbidNonWhitelisted: true },
    );
    expect(errors.map((e) => e.property)).toContain("website");
  });
});

describe("AdminUpdateEnrollmentDto", () => {
  it("accepts an empty body and any single field", async () => {
    expect(await errorsFor(AdminUpdateEnrollmentDto, {})).toEqual([]);
    expect(await errorsFor(AdminUpdateEnrollmentDto, { message: "notas" })).toEqual([]);
    expect(await errorsFor(AdminUpdateEnrollmentDto, { phone: null })).toEqual([]);
  });

  it("validates provided fields", async () => {
    expect(await errorsFor(AdminUpdateEnrollmentDto, { name: "A" })).toContain("name");
    expect(await errorsFor(AdminUpdateEnrollmentDto, { email: "nope" })).toContain("email");
    expect(await errorsFor(AdminUpdateEnrollmentDto, { message: "m".repeat(2001) })).toContain(
      "message",
    );
  });
});
