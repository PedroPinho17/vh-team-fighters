import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});

vi.mock("nodemailer", () => ({ createTransport }));

import { sendResetPasswordEmail } from "./send-reset-password-email";
import { invalidateMailConfigCache } from "../reminders/mail";

describe("sendResetPasswordEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SMTP_HOST;
    invalidateMailConfigCache();
    sendMail.mockResolvedValue({});
  });

  it("does nothing when SMTP is not configured", async () => {
    await sendResetPasswordEmail({
      to: "a@example.com",
      name: "Ana",
      url: "http://localhost/reset",
    });
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("sends a pt-PT reset email when SMTP is configured", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    invalidateMailConfigCache();
    await sendResetPasswordEmail({
      to: "a@example.com",
      name: "Ana",
      url: "http://localhost/admin/reset-password?token=abc",
    });
    expect(createTransport).toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: "Ana", address: "a@example.com" },
        subject: "Repor palavra-passe — VH Team Fighters",
        // localhost never reaches an email
        text: expect.stringContaining("Repor palavra-passe: http://127.0.0.1/admin/reset-password?token=abc"),
        html: expect.stringContaining('href="http://127.0.0.1/admin/reset-password?token=abc"'),
      }),
    );
    const sent = sendMail.mock.calls[0][0] as { html: string; text: string };
    expect(sent.text).toContain("Olá Ana,");
    expect(sent.text).toContain("Cumprimentos,\nVH Team Fighters");
    expect(sent.html).not.toContain("localhost");
  });

  it("swallows transport errors", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    invalidateMailConfigCache();
    sendMail.mockRejectedValue(new Error("smtp down"));
    await expect(
      sendResetPasswordEmail({ to: "a@example.com", name: "Ana", url: "http://x" }),
    ).resolves.toBeUndefined();
  });
});
