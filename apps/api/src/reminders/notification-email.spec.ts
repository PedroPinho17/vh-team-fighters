import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationRecipientChannel as RC, NotificationRecipientStatus as RS } from "@vh/database";

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({ createTransport: vi.fn(() => ({ sendMail })) }));

import { sendNotificationEmail } from "./notification-email";
import { EmailRemindersProcessor } from "./reminders.processor";
import { NOTIFICATION_EMAIL_JOB } from "./reminders.constants";

const row = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  channel: RC.EMAIL,
  status: RS.QUEUED,
  destination: "ana@example.com",
  renderedSubject: "Lembrete",
  renderedBody: "Olá Ana,\n\nTem <35,00 €> por pagar.\nObrigado",
  member: { fullName: "Ana Silva" },
  ...over,
});

describe("sendNotificationEmail", () => {
  const recipients = { findOne: vi.fn(), update: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  const logger = { warn: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    sendMail.mockResolvedValue({});
    recipients.findOne.mockResolvedValue(row());
  });

  it("sends the personalised email and marks it SENT", async () => {
    await sendNotificationEmail("r1", recipients as never, modules, logger);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: "Ana Silva", address: "ana@example.com" },
        subject: "Lembrete",
        text: expect.stringContaining(row().renderedBody),
      }),
    );
    expect(recipients.update).toHaveBeenCalledWith(
      { id: "r1" },
      expect.objectContaining({ status: RS.SENT, error: null, sentAt: expect.any(Date) }),
    );
  });

  it("marks FAILED and rethrows so BullMQ retries; a FAILED row is retried", async () => {
    sendMail.mockRejectedValueOnce(new Error("smtp down"));
    await expect(sendNotificationEmail("r1", recipients as never, modules, logger)).rejects.toThrow("smtp down");
    expect(recipients.update).toHaveBeenCalledWith({ id: "r1" }, { status: RS.FAILED, error: "smtp down" });

    recipients.findOne.mockResolvedValue(row({ status: RS.FAILED }));
    await sendNotificationEmail("r1", recipients as never, modules, logger);
    expect(recipients.update).toHaveBeenLastCalledWith({ id: "r1" }, expect.objectContaining({ status: RS.SENT }));
  });

  it("never sends twice, never sends WhatsApp or skipped rows", async () => {
    for (const r of [row({ status: RS.SENT }), row({ channel: RC.WHATSAPP }), row({ status: RS.SKIPPED }), row({ destination: null }), null]) {
      recipients.findOne.mockResolvedValueOnce(r);
      await sendNotificationEmail("r1", recipients as never, modules, logger);
    }
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("does not send when email sending was switched off meanwhile", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await sendNotificationEmail("r1", recipients as never, modules, logger);
    expect(sendMail).not.toHaveBeenCalled();
    expect(recipients.update).toHaveBeenCalledWith({ id: "r1" }, expect.objectContaining({ status: RS.FAILED }));
  });

  it("a failure saving SENT does not throw (no duplicate email on retry)", async () => {
    recipients.update.mockRejectedValueOnce(new Error("db down"));
    await expect(sendNotificationEmail("r1", recipients as never, modules, logger)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalled();
  });

  it("keeps the admin's message as written, escaped, inside the club layout (no extra signature)", async () => {
    recipients.findOne.mockResolvedValue(row({ renderedBody: "Olá <b>\n\nLinha 1\nLinha 2" }));
    await sendNotificationEmail("r1", recipients as never, modules, logger);
    const sent = sendMail.mock.calls[0][0] as { html: string; text: string };
    expect(sent.html).toContain("Olá &lt;b&gt;<br><br>Linha 1<br>Linha 2</p>");
    expect(sent.html).toContain('<table role="presentation"');
    expect(sent.html).not.toContain("Cumprimentos");
    expect(sent.text.startsWith("Olá <b>\n\nLinha 1\nLinha 2\n\n--\nVH Team Fighters")).toBe(true);
  });
});

describe("EmailRemindersProcessor routes notification jobs", () => {
  it("hands «notification» jobs to sendNotificationEmail", async () => {
    vi.clearAllMocks();
    sendMail.mockResolvedValue({});
    const recipients = {
      findOne: vi.fn().mockResolvedValue(row()),
      update: vi.fn(),
    };
    const modules = { isEnabled: vi.fn().mockResolvedValue(true) };
    const charges = { findOne: vi.fn() };
    const processor = new EmailRemindersProcessor(
      charges as never,
      {} as never,
      {} as never,
      modules as never,
      { getSettings: vi.fn(async () => ({ paymentInstructions: null })) } as never,
      undefined,
      recipients as never,
    );
    await processor.process({ name: NOTIFICATION_EMAIL_JOB, data: { recipientId: "r1" } } as never);
    expect(recipients.findOne).toHaveBeenCalledWith({
      where: { id: "r1" },
      relations: { member: true },
    });
    expect(charges.findOne).not.toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
