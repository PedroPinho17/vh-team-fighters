import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});

vi.mock("nodemailer", () => ({ createTransport }));

import { UsersMailer } from "./users.mailer";
import { invalidateMailConfigCache } from "../reminders/mail";

const INPUT = {
  to: "ana@clube.pt",
  name: "Ana",
  temporaryPassword: "ABCD-EFGH-JKMN-PQRS",
  kind: "created" as const,
};

describe("UsersMailer", () => {
  const original = { ...process.env };
  const mailer = new UsersMailer();

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SMTP_HOST;
    invalidateMailConfigCache();
    sendMail.mockResolvedValue({});
  });

  afterEach(() => {
    process.env = { ...original };
    invalidateMailConfigCache();
  });

  it("does nothing and returns false when SMTP is not configured", async () => {
    await expect(mailer.isEnabled()).resolves.toBe(false);
    await expect(mailer.sendTemporaryPassword(INPUT)).resolves.toBe(false);
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("sends the e-mail when SMTP_HOST is set", async () => {
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_PORT = "465";
    invalidateMailConfigCache();
    await expect(mailer.sendTemporaryPassword(INPUT)).resolves.toBe(true);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: "smtp.example.test", port: 465, secure: true }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: "Ana", address: "ana@clube.pt" },
        text: expect.stringContaining("ABCD-EFGH-JKMN-PQRS"),
      }),
    );
    const sent = sendMail.mock.calls[0][0] as { subject: string; html: string; text: string };
    expect(sent.text).toContain("Palavra-passe temporária: ABCD-EFGH-JKMN-PQRS");
    expect(sent.text).not.toMatch(/password/i);
    expect(sent.html).toMatch(/href="https?:\/\/[^"]+\/admin\/login"/);
    expect(sent.html).not.toContain("localhost");
  });

  it("returns false (never throws) when SMTP fails, without logging the password", async () => {
    process.env.SMTP_HOST = "smtp.example.test";
    invalidateMailConfigCache();
    sendMail.mockRejectedValue(new Error("boom ABCD-EFGH-JKMN-PQRS"));
    const warn = vi
      .spyOn((mailer as unknown as { logger: { warn: () => void } }).logger, "warn")
      .mockImplementation(() => undefined);
    await expect(mailer.sendTemporaryPassword({ ...INPUT, kind: "reset" })).resolves.toBe(false);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("ABCD-EFGH-JKMN-PQRS");
  });
});
