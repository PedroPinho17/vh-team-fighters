import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UpdateSmtpSettingsDto } from "./smtp.dto";

describe("UpdateSmtpSettingsDto", () => {
  it("strips CR/LF from fromName and host", async () => {
    const instance = plainToInstance(UpdateSmtpSettingsDto, {
      enabled: true,
      secure: false,
      fromName: "VH\r\nTeam",
      host: "smtp.example.com\n",
      fromAddress: "a@b.pt",
    });
    expect(await validate(instance)).toHaveLength(0);
    expect(instance.fromName).toBe("VH Team");
    expect(instance.host).toBe("smtp.example.com");
  });

  it("rejects an invalid fromAddress", async () => {
    const instance = plainToInstance(UpdateSmtpSettingsDto, {
      enabled: true,
      secure: false,
      fromAddress: "not-an-email",
    });
    expect(await validate(instance)).not.toHaveLength(0);
  });

  it("rejects port outside 1–65535", async () => {
    const instance = plainToInstance(UpdateSmtpSettingsDto, {
      enabled: false,
      secure: false,
      port: 70000,
    });
    expect(await validate(instance)).not.toHaveLength(0);
  });
});
