import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});

vi.mock("nodemailer", () => ({ createTransport }));

import { UsersMailer } from "./users.mailer";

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
    sendMail.mockResolvedValue({});
  });

  afterEach(() => {
    process.env = { ...original };
  });

  it("does nothing and returns false when SMTP_HOST is not set", async () => {
    expect(mailer.enabled).toBe(false);
    await expect(mailer.sendTemporaryPassword(INPUT)).resolves.toBe(false);
    expect(createTransport).not.toHaveBeenCalled();
  });

  it("sends the e-mail when SMTP_HOST is set", async () => {
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_PORT = "465";
    await expect(mailer.sendTemporaryPassword(INPUT)).resolves.toBe(true);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: "smtp.example.test", port: 465, secure: true }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "ana@clube.pt",
        text: expect.stringContaining("ABCD-EFGH-JKMN-PQRS"),
      }),
    );
  });

  it("returns false (never throws) when SMTP fails, without logging the password", async () => {
    process.env.SMTP_HOST = "smtp.example.test";
    sendMail.mockRejectedValue(new Error("boom ABCD-EFGH-JKMN-PQRS"));
    const warn = vi.spyOn((mailer as unknown as { logger: { warn: () => void } }).logger, "warn").mockImplementation(() => undefined);
    await expect(mailer.sendTemporaryPassword({ ...INPUT, kind: "reset" })).resolves.toBe(false);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("ABCD-EFGH-JKMN-PQRS");
  });
});
