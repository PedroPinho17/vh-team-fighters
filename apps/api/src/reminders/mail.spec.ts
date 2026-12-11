import { afterEach, describe, expect, it } from "vitest";
import {
  assertProductionSmtpAllowed,
  envSmtpConfig,
  formatMailFrom,
  invalidateMailConfigCache,
  isDevLikeSmtp,
  isSmtpConfigured,
  mailRecipient,
  parseSmtpFrom,
  SMTP_DEV_LIKE_PRODUCTION,
} from "./mail";

describe("mail helpers", () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
    invalidateMailConfigCache();
  });

  it("formats and parses from name/address", () => {
    expect(formatMailFrom("VH", "a@b.pt")).toBe("VH <a@b.pt>");
    expect(formatMailFrom("", "a@b.pt")).toBe("a@b.pt");
    expect(parseSmtpFrom("VH Club <noreply@vh.pt>")).toEqual({
      fromName: "VH Club",
      fromAddress: "noreply@vh.pt",
    });
  });

  it("mailRecipient keeps the address and cleans the display name", () => {
    expect(mailRecipient("rui@exemplo.pt", "Rui Silva")).toEqual({
      name: "Rui Silva",
      address: "rui@exemplo.pt",
    });
    expect(mailRecipient("rui@exemplo.pt", "")).toBe("rui@exemplo.pt");
    expect(mailRecipient("rui@exemplo.pt", "   ")).toBe("rui@exemplo.pt");
    expect(mailRecipient("rui@exemplo.pt", null)).toBe("rui@exemplo.pt");
    expect(mailRecipient("rui@exemplo.pt", "Rui\r\nSilva <bcc@evil>")).toEqual({
      name: "Rui Silva bcc@evil",
      address: "rui@exemplo.pt",
    });
    expect(mailRecipient("rui@exemplo.pt", 'Ana "X", <y@z>')).toEqual({
      name: "Ana X y@z",
      address: "rui@exemplo.pt",
    });
    expect(mailRecipient("a@b.pt", "A".repeat(120))).toEqual({
      name: "A".repeat(100),
      address: "a@b.pt",
    });
  });

  it("detects Mailpit / localhost hosts", () => {
    expect(isDevLikeSmtp("127.0.0.1", 1025)).toBe(true);
    expect(isDevLikeSmtp("localhost", 587)).toBe(true);
    expect(isDevLikeSmtp("mailpit", 1025)).toBe(true);
    expect(isDevLikeSmtp("smtp.resend.com", 465)).toBe(false);
  });

  it("isSmtpConfigured requires explicit SMTP_HOST for env source", async () => {
    delete process.env.SMTP_HOST;
    invalidateMailConfigCache();
    await expect(isSmtpConfigured()).resolves.toBe(false);
    process.env.SMTP_HOST = "127.0.0.1";
    invalidateMailConfigCache();
    await expect(isSmtpConfigured()).resolves.toBe(true);
  });

  it("blocks production sends on dev-like SMTP", () => {
    process.env.NODE_ENV = "production";
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    expect(() => assertProductionSmtpAllowed(envSmtpConfig())).toThrow(SMTP_DEV_LIKE_PRODUCTION);
  });
});
