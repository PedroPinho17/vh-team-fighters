import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateEnrollmentDto, UpdateEnrollmentStatusDto } from "./enrollments/enrollments.dto";
import { PresignDto } from "./media/media.dto";
import { UpsertGalleryDto } from "./gallery/gallery.dto";
import { UpsertPersonDto } from "./people/people.dto";
import { UpsertPostDto } from "./posts/posts.dto";
import { UpsertEventDto } from "./events/events.dto";
import { UpsertSlotDto } from "./schedule/schedule.dto";
import { UpdateHomeDto } from "./home/home.dto";
import { UpdateContactDto } from "./contact/contact.dto";
import { UpdateModuleFlagDto } from "./modules/modules.dto";
import { PatchMemberDto, UpsertMemberDto } from "./members/members.dto";

async function errorsOf(Cls: new () => object, plain: Record<string, unknown>) {
  const instance = plainToInstance(Cls, plain);
  return validate(instance);
}

describe("DTO validation", () => {
  it("CreateEnrollmentDto requires consent and valid email", async () => {
    expect(
      await errorsOf(CreateEnrollmentDto, {
        name: "A",
        email: "bad",
        privacyConsent: false,
      }),
    ).not.toHaveLength(0);

    expect(
      await errorsOf(CreateEnrollmentDto, {
        name: "Ana Silva",
        email: "ana@cliente.pt",
        privacyConsent: true,
      }),
    ).toHaveLength(0);
  });

  it("UpdateEnrollmentStatusDto rejects unknown status", async () => {
    expect(await errorsOf(UpdateEnrollmentStatusDto, { status: "DONE" })).not.toHaveLength(0);
    expect(await errorsOf(UpdateEnrollmentStatusDto, { status: "HANDLED" })).toHaveLength(0);
  });

  it("PresignDto allows only image types and known folders", async () => {
    expect(
      await errorsOf(PresignDto, { contentType: "text/html", folder: "gallery" }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(PresignDto, { contentType: "image/png", folder: "../x" }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(PresignDto, { contentType: "image/webp", folder: "people", contentLength: 1024 }),
    ).toHaveLength(0);
  });

  it.each(["image/svg+xml", "text/html", "image/gif"])("PresignDto rejects %s", async (contentType) => {
    expect(
      await errorsOf(PresignDto, { contentType, folder: "gallery", contentLength: 1024 }),
    ).not.toHaveLength(0);
  });

  it("PresignDto accepts image/avif", async () => {
    expect(
      await errorsOf(PresignDto, { contentType: "image/avif", folder: "gallery", contentLength: 1024 }),
    ).toHaveLength(0);
  });

  // Upper bound here is the video cap (100 MB); MediaService keeps images and PDFs at 10 MB.
  it.each([undefined, 0, 100 * 1024 * 1024 + 1, "1024", 1.5])(
    "PresignDto rejects contentLength %j",
    async (contentLength) => {
      expect(
        await errorsOf(PresignDto, { contentType: "image/png", folder: "gallery", contentLength }),
      ).not.toHaveLength(0);
    },
  );

  it.each(["sponsors", "associacao", "modalities", "members"])(
    "PresignDto accepts the Phase 1B upload folder %j",
    async (folder) => {
      expect(
        await errorsOf(PresignDto, { contentType: "image/png", folder, contentLength: 1024 }),
      ).toHaveLength(0);
    },
  );

  it("UpsertGalleryDto requires imageKey", async () => {
    expect(await errorsOf(UpsertGalleryDto, {})).not.toHaveLength(0);
    expect(
      await errorsOf(UpsertGalleryDto, { imageKey: "gallery/a.png", published: true }),
    ).toHaveLength(0);
  });

  it("UpsertPersonDto requires role FIGHTER|COACH", async () => {
    expect(
      await errorsOf(UpsertPersonDto, { role: "FAN", name: "X", bio: "y" }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(UpsertPersonDto, {
        role: "FIGHTER",
        name: "Rui",
        bio: "Kickboxer",
      }),
    ).toHaveLength(0);
  });

  it("UpsertPostDto requires title, slug and body", async () => {
    expect(await errorsOf(UpsertPostDto, { title: "T" })).not.toHaveLength(0);
    expect(
      await errorsOf(UpsertPostDto, {
        title: "Notícia",
        slug: "noticia",
        body: "Texto",
      }),
    ).toHaveLength(0);
  });

  it("UpsertEventDto requires title and date", async () => {
    expect(await errorsOf(UpsertEventDto, { title: "Fight" })).not.toHaveLength(0);
    expect(
      await errorsOf(UpsertEventDto, {
        title: "Fight Night",
        date: "2026-11-01T20:00:00.000Z",
      }),
    ).toHaveLength(0);
  });

  it("UpsertSlotDto validates weekday", async () => {
    expect(
      await errorsOf(UpsertSlotDto, {
        day: "Funday",
        startTime: "18:00",
        endTime: "19:00",
        modality: "Kick",
      }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(UpsertSlotDto, {
        day: "MONDAY",
        startTime: "18:00",
        endTime: "19:00",
        modality: "Kick",
      }),
    ).toHaveLength(0);
  });

  it("UpdateHomeDto requires hero fields", async () => {
    expect(await errorsOf(UpdateHomeDto, { heroTitle: "VH" })).not.toHaveLength(0);
    expect(
      await errorsOf(UpdateHomeDto, {
        heroTitle: "VH",
        heroSubtitle: "Fight",
        bodyText: "Body",
        ctaPrimaryLabel: "Inscrever",
        ctaPrimaryHref: "/inscricao",
      }),
    ).toHaveLength(0);
  });

  it("UpdateModuleFlagDto requires a boolean enabled", async () => {
    expect(await errorsOf(UpdateModuleFlagDto, { enabled: true })).toHaveLength(0);
    expect(await errorsOf(UpdateModuleFlagDto, { enabled: false })).toHaveLength(0);
    expect(await errorsOf(UpdateModuleFlagDto, { enabled: "yes" })).not.toHaveLength(0);
    expect(await errorsOf(UpdateModuleFlagDto, {})).not.toHaveLength(0);
  });

  it("UpdateContactDto validates email and phone when present", async () => {
    expect(await errorsOf(UpdateContactDto, { email: "not-an-email" })).not.toHaveLength(0);
    expect(
      await errorsOf(UpdateContactDto, { email: "contacto@vhteamfighters.pt", phone: "912" }),
    ).not.toHaveLength(0);
    expect(
      await errorsOf(UpdateContactDto, {
        email: "contacto@vhteamfighters.pt",
        phone: "912345678",
      }),
    ).toHaveLength(0);
  });

  describe("Member DTOs (M5: 400 instead of a Postgres 500)", () => {
    const valid = { fullName: "Ana Silva", isAthlete: true };
    const fieldErrors = async (Cls: new () => object, plain: Record<string, unknown>, field: string) =>
      (await errorsOf(Cls, plain)).filter((e) => e.property === field);

    it.each([
      ["fullName", 201],
      ["email", 321],
      ["phone", 41],
      ["nif", 21],
      ["guardianName", 201],
      ["guardianPhone", 41],
      ["memberNumber", 41],
      ["notes", 5001],
    ])("rejects %s longer than its column (%i chars)", async (field, length) => {
      const value = field.toLowerCase().includes("email")
        ? `${"a".repeat(length - 8)}@exem.pt`
        : "9".repeat(length);
      for (const Cls of [UpsertMemberDto, PatchMemberDto]) {
        expect(await fieldErrors(Cls, { ...valid, [field]: value }, field)).not.toHaveLength(0);
      }
    });

    it("accepts values at the column limit", async () => {
      expect(
        await errorsOf(UpsertMemberDto, {
          ...valid,
          fullName: "x".repeat(200),
          phone: "912345678",
          nif: "502757191",
          memberNumber: "7".repeat(40),
        }),
      ).toHaveLength(0);
    });

    it("rejects invalid Portuguese phone and NIF when non-empty", async () => {
      expect(await fieldErrors(UpsertMemberDto, { ...valid, phone: "951234567" }, "phone")).not.toHaveLength(0);
      expect(await fieldErrors(UpsertMemberDto, { ...valid, nif: "502757192" }, "nif")).not.toHaveLength(0);
      expect(await fieldErrors(UpsertMemberDto, { ...valid, phone: "" }, "phone")).toHaveLength(0);
      expect(await fieldErrors(UpsertMemberDto, { ...valid, nif: "" }, "nif")).toHaveLength(0);
    });

    it.each(["email", "guardianEmail"])("%s must be a valid email when provided", async (field) => {
      expect(await fieldErrors(UpsertMemberDto, { ...valid, [field]: "not-an-email" }, field)).not.toHaveLength(0);
      expect(await fieldErrors(PatchMemberDto, { [field]: "ana@" }, field)).not.toHaveLength(0);
      expect(await fieldErrors(UpsertMemberDto, { ...valid, [field]: "ana@example.pt" }, field)).toHaveLength(0);
      // Surrounding spaces are trimmed before validation.
      expect(await fieldErrors(UpsertMemberDto, { ...valid, [field]: "  ana@example.pt " }, field)).toHaveLength(0);
    });

    it.each([null, ""])("email may be cleared with %j", async (value) => {
      expect(await fieldErrors(UpsertMemberDto, { ...valid, email: value }, "email")).toHaveLength(0);
      expect(await fieldErrors(PatchMemberDto, { guardianEmail: value }, "guardianEmail")).toHaveLength(0);
    });
  });
});
