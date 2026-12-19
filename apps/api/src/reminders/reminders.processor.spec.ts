import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "@nestjs/common";
import {
  ChargeStatus,
  MemberStatus,
  PlanKind,
  ReminderSendStatus,
  ReminderType,
} from "@vh/database";
import { mockQb } from "../testing/query-builder.mock";

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({ createTransport: vi.fn(() => ({ sendMail })) }));

import { setEmailRenderer } from "../emails/email-registry";
import { EmailRemindersProcessor } from "./reminders.processor";
import { REMINDERS_DAILY_JOB } from "./reminders.constants";

function makeCharge(over: Record<string, unknown> = {}, member: Record<string, unknown> = {}) {
  return {
    id: "c1",
    kind: PlanKind.TRAINING,
    period: "2026-03",
    dueDate: "2026-03-08",
    amountCents: 3000,
    status: ChargeStatus.PENDING,
    plan: { name: "Mensalidade" },
    member: {
      fullName: "Ana",
      email: "ana@example.com",
      guardianEmail: null,
      status: MemberStatus.ACTIVE,
      ...member,
    },
    ...over,
  };
}

describe("EmailRemindersProcessor", () => {
  const charges = { findOne: vi.fn() };
  const payments = { findOneBy: vi.fn(), createQueryBuilder: vi.fn() };
  const logs = { findOne: vi.fn(), save: vi.fn(), create: vi.fn((x) => x), createQueryBuilder: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  const billing = {
    getSettings: vi.fn(async () => ({ paymentInstructions: null })),
  };
  let processor: EmailRemindersProcessor;
  let sentInsert: ReturnType<typeof mockQb>;

  const job = (data: Record<string, unknown>) => ({ data }) as never;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    logs.findOne.mockResolvedValue(null);
    logs.save.mockResolvedValue({});
    sendMail.mockResolvedValue({});
    payments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "0" } }));
    sentInsert = mockQb({ execute: {} });
    logs.createQueryBuilder.mockReturnValue(sentInsert);
    charges.findOne.mockResolvedValue(makeCharge());
    processor = new EmailRemindersProcessor(
      charges as never,
      payments as never,
      logs as never,
      modules as never,
      billing as never,
    );
  });

  describe("H2 — never re-send a delivered email", () => {
    it("records SENT with INSERT … ON CONFLICT DO NOTHING after a successful send", async () => {
      await processor.process(job({ type: ReminderType.BEFORE_DUE, chargeId: "c1" }));
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: { name: "Ana", address: "ana@example.com" },
        }),
      );
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(sentInsert.orIgnore).toHaveBeenCalled();
      expect(sentInsert.values).toHaveBeenCalledWith(
        expect.objectContaining({ status: ReminderSendStatus.SENT, recipientEmail: "ana@example.com" }),
      );
      expect(logs.save).not.toHaveBeenCalled(); // no FAILED row
    });

    it("if the SENT row cannot be saved: logs loudly, writes no FAILED row and does NOT throw (no BullMQ retry)", async () => {
      const errorLog = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
      sentInsert.execute.mockRejectedValueOnce(new Error("db down"));
      await expect(
        processor.process(job({ type: ReminderType.OVERDUE, chargeId: "c1" })),
      ).resolves.toBeUndefined();
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(logs.save).not.toHaveBeenCalled();
      expect(errorLog).toHaveBeenCalledWith(expect.stringContaining("was SENT"));
      errorLog.mockRestore();
    });

    it("a failed SEND writes a FAILED row and rethrows (so BullMQ retries)", async () => {
      sendMail.mockRejectedValueOnce(new Error("smtp down"));
      await expect(
        processor.process(job({ type: ReminderType.BEFORE_DUE, chargeId: "c1" })),
      ).rejects.toThrow("smtp down");
      expect(logs.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: ReminderSendStatus.FAILED, errorMessage: "smtp down" }),
      );
      expect(sentInsert.execute).not.toHaveBeenCalled();
    });

    it("a retry after a logged SENT sends nothing", async () => {
      logs.findOne.mockResolvedValue({ id: "log-1" });
      await processor.process(job({ type: ReminderType.BEFORE_DUE, chargeId: "c1" }));
      expect(sendMail).not.toHaveBeenCalled();
    });
  });

  describe("M4 — no payment reminders for members who left / paused", () => {
    it.each([MemberStatus.LEFT, MemberStatus.PAUSED])(
      "skips BEFORE_DUE / OVERDUE for a %s member",
      async (status) => {
        charges.findOne.mockResolvedValue(makeCharge({}, { status }));
        await processor.process(job({ type: ReminderType.BEFORE_DUE, chargeId: "c1" }));
        await processor.process(job({ type: ReminderType.OVERDUE, chargeId: "c1" }));
        expect(sendMail).not.toHaveBeenCalled();
      },
    );

    it("still sends the RECEIPT for a payment a LEFT member actually made", async () => {
      charges.findOne.mockResolvedValue(makeCharge({}, { status: MemberStatus.LEFT }));
      payments.findOneBy.mockResolvedValue({ id: "pay-1", amountCents: 3000 });
      payments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "3000" } }));
      await processor.process(
        job({ type: ReminderType.RECEIPT, chargeId: "c1", paymentId: "pay-1" }),
      );
      expect(sendMail).toHaveBeenCalledTimes(1);
    });
  });

  describe("PDF receipt attachments", () => {
    it("attaches the PDF when payment_receipts is on", async () => {
      charges.findOne.mockResolvedValue(
        makeCharge({ status: ChargeStatus.PAID, amountCents: 3000 }),
      );
      payments.findOneBy.mockResolvedValue({ id: "pay-1", amountCents: 3000 });
      payments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "3000" } }));
      const receipts = {
        tryBuildAttachment: vi.fn().mockResolvedValue({
          buffer: Buffer.from("%PDF-1.4"),
          reference: "COMP-2026-ABCDEF",
          filename: "comprovativo-COMP-2026-ABCDEF.pdf",
        }),
      };
      processor = new EmailRemindersProcessor(
        charges as never,
        payments as never,
        logs as never,
        modules as never,
        billing as never,
        receipts as never,
      );
      await processor.process(
        job({ type: ReminderType.RECEIPT, chargeId: "c1", paymentId: "pay-1" }),
      );
      expect(receipts.tryBuildAttachment).toHaveBeenCalledWith(
        expect.objectContaining({ paymentId: "pay-1" }),
      );
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: [
            expect.objectContaining({
              filename: "comprovativo-COMP-2026-ABCDEF.pdf",
              contentType: "application/pdf",
            }),
          ],
        }),
      );
    });

    it("sends without attachment when PDF generation returns null (module off / error)", async () => {
      charges.findOne.mockResolvedValue(
        makeCharge({ status: ChargeStatus.PAID, amountCents: 3000 }),
      );
      payments.findOneBy.mockResolvedValue({ id: "pay-1", amountCents: 3000 });
      payments.createQueryBuilder.mockReturnValue(mockQb({ getRawOne: { sum: "3000" } }));
      const receipts = { tryBuildAttachment: vi.fn().mockResolvedValue(null) };
      processor = new EmailRemindersProcessor(
        charges as never,
        payments as never,
        logs as never,
        modules as never,
        billing as never,
        receipts as never,
      );
      await processor.process(
        job({ type: ReminderType.RECEIPT, chargeId: "c1", paymentId: "pay-1" }),
      );
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ attachments: undefined }),
      );
    });
  });

  it("does nothing when email_reminders is off", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "email_reminders");
    await processor.process(job({ type: ReminderType.BEFORE_DUE, chargeId: "c1" }));
    expect(charges.findOne).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe("EmailRemindersProcessor — «Enviar teste para mim»", () => {
  it("sends the rendered test email as queued, even with email reminders off", async () => {
    vi.clearAllMocks();
    sendMail.mockResolvedValue({});
    const modules = { isEnabled: vi.fn().mockResolvedValue(false) };
    const billingStub = { getSettings: vi.fn(async () => ({ paymentInstructions: null })) };
    const processor = new EmailRemindersProcessor(
      {} as never,
      {} as never,
      {} as never,
      modules as never,
      billingStub as never,
    );
    await processor.process({
      name: "email-test",
      data: {
        to: "eu@vhteamfighters.pt",
        name: "Admin VH",
        subject: "[TESTE] Olá",
        html: "<p>Olá</p>",
        text: "Olá",
      },
    } as never);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: "Admin VH", address: "eu@vhteamfighters.pt" },
        subject: "[TESTE] Olá",
        html: "<p>Olá</p>",
        text: "Olá",
      }),
    );
    expect(modules.isEnabled).not.toHaveBeenCalled();
  });
});

describe("EmailRemindersProcessor — templates from «Emails»", () => {
  afterEach(() => setEmailRenderer(null));

  it("sends nothing (and logs nothing) when the optional email was switched off", async () => {
    vi.clearAllMocks();
    setEmailRenderer(async () => null);
    const charges = { findOne: vi.fn().mockResolvedValue(makeCharge()) };
    const payments = { createQueryBuilder: vi.fn().mockReturnValue(mockQb({ getRawOne: { sum: "0" } })) };
    const logs = { findOne: vi.fn().mockResolvedValue(null), save: vi.fn(), createQueryBuilder: vi.fn() };
    const modules = { isEnabled: vi.fn().mockResolvedValue(true) };
    const billingStub = { getSettings: vi.fn(async () => ({ paymentInstructions: null })) };
    const processor = new EmailRemindersProcessor(
      charges as never,
      payments as never,
      logs as never,
      modules as never,
      billingStub as never,
    );
    await processor.process({ data: { type: ReminderType.OVERDUE, chargeId: "c1" } } as never);
    expect(sendMail).not.toHaveBeenCalled();
    expect(logs.save).not.toHaveBeenCalled();
    expect(logs.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("uses the edited template with the reminder's values", async () => {
    vi.clearAllMocks();
    sendMail.mockResolvedValue({});
    const seen: Array<[string, Record<string, string>]> = [];
    setEmailRenderer(async (key, vars) => {
      seen.push([key, vars]);
      return { subject: `Editado ${vars.nome}`, preheader: "", html: "<p>x</p>", text: "x" };
    });
    const charges = { findOne: vi.fn().mockResolvedValue(makeCharge()) };
    const payments = { createQueryBuilder: vi.fn().mockReturnValue(mockQb({ getRawOne: { sum: "0" } })) };
    const logs = { findOne: vi.fn().mockResolvedValue(null), save: vi.fn(), create: vi.fn((x) => x), createQueryBuilder: vi.fn().mockReturnValue(mockQb({ execute: {} })) };
    const modules = { isEnabled: vi.fn().mockResolvedValue(true) };
    const billingStub = { getSettings: vi.fn(async () => ({ paymentInstructions: null })) };
    const processor = new EmailRemindersProcessor(
      charges as never,
      payments as never,
      logs as never,
      modules as never,
      billingStub as never,
    );
    await processor.process({ data: { type: ReminderType.BEFORE_DUE, chargeId: "c1" } } as never);
    expect(seen[0][0]).toBe("payment_before_due");
    expect(seen[0][1]).toMatchObject({ nome: "Ana", valor: "30,00 €", vencimento: "08/03/2026", periodo: "março de 2026" });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ subject: "Editado Ana", html: "<p>x</p>" }));
  });
});

describe("EmailRemindersProcessor: daily reminders job", () => {
  const modules = { isEnabled: vi.fn() };
  const reminders = { run: vi.fn() };
  const make = (withService = true) =>
    new EmailRemindersProcessor(
      {} as never,
      {} as never,
      {} as never,
      modules as never,
      {} as never,
      undefined,
      undefined,
      withService ? (reminders as never) : undefined,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    reminders.run.mockResolvedValue({ enqueued: 2, beforeDue: 1, overdue: 1 });
  });

  it("runs the reminders with the settings defaults and no actor", async () => {
    await make().process({ name: REMINDERS_DAILY_JOB, data: {} } as never);
    expect(modules.isEnabled).toHaveBeenCalledWith("email_reminders");
    expect(reminders.run).toHaveBeenCalledWith({}, {});
  });

  it("does nothing with the email_reminders module off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await make().process({ name: REMINDERS_DAILY_JOB, data: {} } as never);
    expect(reminders.run).not.toHaveBeenCalled();
  });

  it("is a no-op without the service and never sends an email itself", async () => {
    await make(false).process({ name: REMINDERS_DAILY_JOB, data: {} } as never);
    expect(sendMail).not.toHaveBeenCalled();
  });
});
