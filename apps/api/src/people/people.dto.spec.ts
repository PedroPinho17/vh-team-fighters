import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import {
  ConfirmPersonCvDto,
  UpsertPersonCredentialDto,
  UpsertPersonDto,
  UpsertPersonMilestoneDto,
  maxCareerYear,
} from "./people.dto";

async function errorProps(Cls: new () => object, plain: Record<string, unknown>) {
  const errors = await validate(plainToInstance(Cls, plain));
  return errors.map((e) => e.property).sort();
}

const personBase = {
  role: "COACH",
  name: "Ana",
  bio: "Bio",
};

const milestoneBase = {
  year: 2020,
  title: "Título",
};

describe("people career DTOs", () => {
  it("maxCareerYear is current year + 1", () => {
    expect(maxCareerYear(new Date("2024-06-01T00:00:00Z"))).toBe(2025);
  });

  it("UpsertPersonDto accepts career fields in range", async () => {
    expect(
      await errorProps(UpsertPersonDto, {
        ...personBase,
        yearsExperience: 10,
        rank: "Faixa preta",
        foundedYear: 2010,
        championsSinceYear: 2015,
      }),
    ).toEqual([]);
  });

  it("UpsertPersonDto rejects yearsExperience outside 0–80", async () => {
    expect(
      await errorProps(UpsertPersonDto, { ...personBase, yearsExperience: -1 }),
    ).toContain("yearsExperience");
    expect(
      await errorProps(UpsertPersonDto, { ...personBase, yearsExperience: 81 }),
    ).toContain("yearsExperience");
  });

  it("UpsertPersonDto rejects career years below 1950 or above max", async () => {
    expect(
      await errorProps(UpsertPersonDto, { ...personBase, foundedYear: 1949 }),
    ).toContain("foundedYear");
    expect(
      await errorProps(UpsertPersonDto, {
        ...personBase,
        championsSinceYear: maxCareerYear() + 1,
      }),
    ).toContain("championsSinceYear");
  });

  it("UpsertPersonMilestoneDto trims title and rejects blank titles", async () => {
    expect(await errorProps(UpsertPersonMilestoneDto, milestoneBase)).toEqual([]);
    expect(
      await errorProps(UpsertPersonMilestoneDto, { ...milestoneBase, title: "  " }),
    ).toContain("title");
  });

  it("UpsertPersonMilestoneDto rejects year out of bounds", async () => {
    expect(
      await errorProps(UpsertPersonMilestoneDto, { ...milestoneBase, year: 1949 }),
    ).toContain("year");
    expect(
      await errorProps(UpsertPersonMilestoneDto, {
        ...milestoneBase,
        year: maxCareerYear() + 1,
      }),
    ).toContain("year");
  });

  it("UpsertPersonCredentialDto requires a non-blank title", async () => {
    expect(await errorProps(UpsertPersonCredentialDto, { title: "CINT" })).toEqual([]);
    expect(await errorProps(UpsertPersonCredentialDto, { title: "   " })).toContain("title");
  });

  it("ConfirmPersonCvDto requires a key", async () => {
    expect(await errorProps(ConfirmPersonCvDto, { key: "cvs/x.pdf" })).toEqual([]);
    expect(await errorProps(ConfirmPersonCvDto, { key: "" })).toContain("key");
  });
});
