import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});

vi.mock("nodemailer", () => ({ createTransport }));

import { sendResetPasswordEmail } from "./send-reset-password-email";

describe("sendResetPasswordEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SMTP_HOST;
    sendMail.mockResolvedValue({});
  });

  it("does nothing when SMTP_HOST is not set", async () => {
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
    await sendResetPasswordEmail({
      to: "a@example.com",
      name: "Ana",
      url: "http://localhost/admin/reset-password?token=abc",
    });
    expect(createTransport).toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "a@example.com",
        subject: expect.stringMatching(/palavra-passe/i),
        text: expect.stringContaining("http://localhost/admin/reset-password?token=abc"),
      }),
    );
  });

  it("swallows transport errors", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    sendMail.mockRejectedValue(new Error("smtp down"));
    await expect(
      sendResetPasswordEmail({ to: "a@example.com", name: "Ana", url: "http://x" }),
    ).resolves.toBeUndefined();
  });
});
