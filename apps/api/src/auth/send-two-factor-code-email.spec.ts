import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});

vi.mock("nodemailer", () => ({ createTransport }));

import { sendTwoFactorCodeEmail } from "./send-two-factor-code-email";
import { authRateLimitRules, authTwoFactorOptions } from "./auth.config";
import { invalidateMailConfigCache } from "../reminders/mail";

describe("sendTwoFactorCodeEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SMTP_HOST;
    invalidateMailConfigCache();
    sendMail.mockResolvedValue({});
  });

  it("does nothing when SMTP is not configured", async () => {
    await sendTwoFactorCodeEmail({ to: "a@example.com", name: "Ana", code: "482913" });
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("sends the pt-PT «Código de acesso» email with the code and its validity", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    invalidateMailConfigCache();
    await sendTwoFactorCodeEmail({ to: "a@example.com", name: "Ana", code: "482913" });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: "Ana", address: "a@example.com" },
        subject: "Código de acesso — VH Team Fighters",
      }),
    );
    const sent = sendMail.mock.calls[0][0] as { html: string; text: string };
    expect(sent.text).toContain("Olá Ana,");
    expect(sent.text).toContain("482913");
    expect(sent.text).toContain(`válido durante ${authTwoFactorOptions.otpOptions.period} minutos`);
    expect(sent.html).toContain("<strong>482913</strong>");
  });

  it("swallows transport errors and never logs the code", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    invalidateMailConfigCache();
    sendMail.mockRejectedValue(new Error("smtp down 482913"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const log = vi.spyOn(process.stdout, "write");
    await expect(sendTwoFactorCodeEmail({ to: "a@example.com", name: "Ana", code: "482913" })).resolves.toBeUndefined();
    const written = [...warn.mock.calls, ...log.mock.calls].flat().map(String).join("\n");
    expect(written).not.toContain("482913");
    warn.mockRestore();
    log.mockRestore();
  });
});

describe("email second-factor settings", () => {
  it("6 digits, 5 minutes, stored hashed, 5 tries", () => {
    expect(authTwoFactorOptions.otpOptions).toEqual({ digits: 6, period: 5, storeOTP: "hashed", allowedAttempts: 5 });
  });

  it("limits sends and tries per minute", () => {
    expect(authRateLimitRules["/two-factor/send-otp"]).toEqual({ window: 60, max: 3 });
    expect(authRateLimitRules["/two-factor/verify-otp"]).toEqual({ window: 60, max: 5 });
  });
});
