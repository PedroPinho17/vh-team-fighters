import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UpdateContactDto } from "./contact.dto";

async function mapErrors(mapEmbedUrl: unknown) {
  const errors = await validate(plainToInstance(UpdateContactDto, { mapEmbedUrl }));
  return errors.filter((e) => e.property === "mapEmbedUrl");
}

describe("UpdateContactDto.mapEmbedUrl", () => {
  it.each([
    "https://www.google.com/maps/embed?pb=!1m18!1m12",
    "https://www.google.com/maps/embed",
    "https://www.google.com/maps/embed/v1/place?key=abc&q=Lisboa",
  ])("accepts %s", async (url) => {
    expect(await mapErrors(url)).toHaveLength(0);
  });

  it.each([null, ""])("accepts %j (clears the map)", async (value) => {
    expect(await mapErrors(value)).toHaveLength(0);
  });

  it("accepts the field being omitted", async () => {
    expect(await validate(plainToInstance(UpdateContactDto, {}))).toHaveLength(0);
  });

  it.each([
    "http://www.google.com/maps/embed?pb=1",
    "https://evil.example/maps/embed",
    "https://www.google.com/maps?q=Lisboa",
    "https://www.google.com.evil.example/maps/embed",
    "https://www.google.com/maps/embedded",
    "https://www.google.com/maps/embed?pb=1 onload=x",
    'https://www.google.com/maps/embed?pb="><script>',
    "javascript:alert(1)",
  ])("rejects %s", async (url) => {
    expect(await mapErrors(url)).not.toHaveLength(0);
  });

  it("rejects a URL longer than 2048 characters", async () => {
    expect(
      await mapErrors(`https://www.google.com/maps/embed?pb=${"a".repeat(2100)}`),
    ).not.toHaveLength(0);
  });

  it("rejects a non-string value", async () => {
    expect(await mapErrors(123)).not.toHaveLength(0);
  });
});
