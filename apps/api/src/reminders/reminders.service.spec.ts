import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChargeKind, MemberStatus, ReminderSendStatus, ReminderType } from "@vh/database";
import { addDaysUtc, RemindersService } from "./reminders.service";
import { defaultEmailContent } from "@vh/shared";
import { FALLBACK_EMAIL_LAYOUT, renderTemplateWith } from "../emails/email-registry";
import { formatDatePt, formatEurosPt, reminderEmailTemplate, type ReminderEmailInput } from "./reminder-email";

/** What the processor sends with the original templates. */
function buildReminderEmail(input: ReminderEmailInput) {
  const t = reminderEmailTemplate(input);
  return { key: t.key, ...renderTemplateWith(t.key, defaultEmailContent(t.key), FALLBACK_EMAIL_LAYOUT, t.vars) };
}
import { EMAIL_REMINDERS_QUEUE } from "./reminders.constants";
import { mockQb } from "../testing/query-builder.mock";

describe("reminder-email", () => {
  const base = {
    kind: ChargeKind.MONTHLY,
    memberName: "Ana <b>",
    planName: "Mensalidade",
    period: "2026-03",
    dueDate: "2026-03-08",
    amountCents: 3000,
  };

  it("formats euros and dates in pt-PT", () => {
    expect(formatEurosPt(3050)).toMatch(/30,50\s*€/);
    expect(formatDatePt("2026-03-08")).toBe("08/03/2026");
  });

  it("builds BEFORE_DUE, OVERDUE and RECEIPT copy without emojis, escaping HTML", () => {
    const before = buildReminderEmail({ ...base, type: ReminderType.BEFORE_DUE });
    expect(before.key).toBe("payment_before_due");
    expect(before.subject).toBe("Lembrete: mensalidade com vencimento a 08/03/2026");
    expect(before.text).toMatch(
      /Lembramos que a sua mensalidade referente a março de 2026 no valor de 30,00\s*€ vence a 08\/03\/2026\./,
    );
    expect(before.text).not.toMatch(/mensalidade \(Mensalidade/);
    expect(before.text).toContain("vence a 08/03/2026");
    expect(before.html).toContain("Ana &lt;b&gt;");

    const overdue = buildReminderEmail({ ...base, type: ReminderType.OVERDUE });
    expect(overdue.subject).toBe("Pagamento em atraso: mensalidade de março de 2026");
    expect(overdue.text).toContain("em atraso desde 08/03/2026");

    const partial = buildReminderEmail({
      ...base,
      type: ReminderType.RECEIPT,
      amountCents: 1000,
      remainingCents: 2000,
    });
    expect(partial.text).toMatch(/pagamento de 10,00\s*€/);
    expect(partial.text).toMatch(
      /Ainda se encontra em dívida o valor de 20,00\s*€, com vencimento a 08\/03\/2026\./,
    );
    expect(partial.subject).toBe("Recibo de pagamento - Mensalidade (março de 2026)");

    const full = buildReminderEmail({
      ...base,
      type: ReminderType.RECEIPT,
      kind: ChargeKind.MEMBERSHIP,
      remainingCents: 0,
    });
    expect(full.text).toContain("quota de sócio");
    expect(full.text).toContain("totalmente regularizada");

    const grouped = buildReminderEmail({
      ...base,
      type: ReminderType.RECEIPT,
      amountCents: 6000,
      remainingCents: 0,
      groupedLines: [
        { label: "Inscrição", amountCents: 2500 },
        { label: "Mensalidade de março", amountCents: 3500 },
      ],
    });
    expect(grouped.key).toBe("payment_receipt_grouped");
    expect(grouped.subject).toBe("Recibo de pagamento - VH Team Fighters");
    expect(grouped.html).toMatch(/- Inscrição: 25,00\s*€<br>- Mensalidade de março: 35,00\s*€/);

    const noPlan = buildReminderEmail({ ...base, planName: "", type: ReminderType.OVERDUE });
    expect(noPlan.text).toContain("A sua mensalidade referente a março de 2026");
    expect(noPlan.text).not.toMatch(/mensalidade \(Mensalidade/);

    for (const mail of [before, overdue, partial, full]) {
      expect(/\p{Extended_Pictographic}/u.test(mail.text + mail.html)).toBe(false);
    }
  });
});

describe("RemindersService.run", () => {
  const charges = { createQueryBuilder: vi.fn() };
  const logs = { find: vi.fn() };
  const queue = { add: vi.fn(), getJob: vi.fn().mockResolvedValue(null) };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  const billing = {
    getSettings: vi.fn(async () => ({
      daysBeforeDueReminder: 3,
      graceDaysBeforeOverdue: 0,
      daysAfterOverdueReminder: 0,
      paymentInstructions: null,
    })),
  };
  let service: RemindersService;

  const member = (email: string | null) => ({ email, guardianEmail: null });
  const dueIn = (days: number) => addDaysUtc(new Date().toISOString().slice(0, 10), days);

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    logs.find.mockResolvedValue([]);
    service = new RemindersService(
      charges as never,
      logs as never,
      queue as never,
      modules as never,
      audit as never,
      billing as never,
    );
  });

  it("uses the email-reminders queue name", () => {
    expect(EMAIL_REMINDERS_QUEUE).toBe("email-reminders");
  });

  it("enqueues BEFORE_DUE / OVERDUE, skipping no-email and already-sent charges", async () => {
    charges.createQueryBuilder.mockReturnValue(
      mockQb({
        getMany: [
          { id: "c-over", dueDate: dueIn(-5), member: member("a@x.pt") },
          { id: "c-soon", dueDate: dueIn(2), member: member("b@x.pt") },
          { id: "c-noemail", dueDate: dueIn(1), member: member(null) },
          { id: "c-sent", dueDate: dueIn(-1), member: member("c@x.pt") },
        ],
      }),
    );
    logs.find.mockResolvedValue([
      { chargeId: "c-sent", type: ReminderType.OVERDUE, status: ReminderSendStatus.SENT },
    ]);

    const res = await service.run({}, { id: "u1", role: "ADMIN" });
    expect(res).toEqual({
      dryRun: false,
      daysBeforeDue: 3,
      beforeDue: 1,
      overdue: 1,
      enqueued: 2,
      skippedAlreadySent: 1,
      skippedNoEmail: 1,
    });
    expect(queue.add).toHaveBeenCalledTimes(2);
    expect(queue.add).toHaveBeenCalledWith(
      "overdue",
      { type: ReminderType.OVERDUE, chargeId: "c-over" },
      expect.objectContaining({ jobId: "OVERDUE-c-over" }),
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "REMINDERS_RUN" }));
  });

  it("filters charges by ChargeKind (never PlanKind) and only unpaid statuses, so WAIVED is never reminded", async () => {
    const qb = mockQb({ getMany: [] });
    charges.createQueryBuilder.mockReturnValue(qb);
    await service.run({});
    const params = Object.assign(
      {},
      ...(qb.andWhere as ReturnType<typeof vi.fn>).mock.calls.map((c: unknown[]) => c[1] ?? {}),
      ...(qb.where as ReturnType<typeof vi.fn>).mock.calls.map((c: unknown[]) => c[1] ?? {}),
    ) as { kinds: string[]; statuses: string[] };
    expect(params.kinds).toEqual([ChargeKind.REGISTRATION, ChargeKind.MONTHLY, ChargeKind.MEMBERSHIP]);
    expect(params.statuses).toEqual(["PENDING", "PARTIAL"]);
  });

  it("dryRun counts without enqueueing or auditing", async () => {
    charges.createQueryBuilder.mockReturnValue(
      mockQb({ getMany: [{ id: "c1", dueDate: dueIn(1), member: member("a@x.pt") }] }),
    );
    const res = await service.run({ dryRun: true, daysBeforeDue: 5 });
    expect(res).toMatchObject({ dryRun: true, daysBeforeDue: 5, beforeDue: 1, enqueued: 0 });
    expect(queue.add).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("removes a failed prior reminder job before re-queueing", async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    queue.getJob.mockResolvedValue({
      getState: vi.fn().mockResolvedValue("failed"),
      remove,
    });
    charges.createQueryBuilder.mockReturnValue(
      mockQb({ getMany: [{ id: "c-over", dueDate: dueIn(-1), member: member("a@x.pt") }] }),
    );
    await service.run({}, { id: "u1", role: "ADMIN" });
    expect(remove).toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledWith(
      "overdue",
      { type: ReminderType.OVERDUE, chargeId: "c-over" },
      expect.objectContaining({ jobId: "OVERDUE-c-over" }),
    );
  });

  it("only selects charges of ACTIVE members (no reminders after leaving / pausing)", async () => {
    const qb = mockQb({ getMany: [] });
    charges.createQueryBuilder.mockReturnValue(qb);
    await service.run({});
    expect(qb.andWhere).toHaveBeenCalledWith("m.status = :memberStatus", {
      memberStatus: MemberStatus.ACTIVE,
    });
  });

  it("does nothing when both billing modules are off", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const res = await service.run({});
    expect(res.enqueued).toBe(0);
    expect(charges.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("the daily run (no options, no actor) uses the days from the billing settings", async () => {
    billing.getSettings.mockResolvedValueOnce({
      daysBeforeDueReminder: 5,
      graceDaysBeforeOverdue: 2,
      daysAfterOverdueReminder: 3,
      paymentInstructions: null,
    });
    charges.createQueryBuilder.mockReturnValue(
      mockQb({
        getMany: [
          { id: "c-in5", dueDate: dueIn(5), member: member("a@x.pt") },
          { id: "c-in6", dueDate: dueIn(6), member: member("b@x.pt") },
          { id: "c-late4", dueDate: dueIn(-4), member: member("c@x.pt") },
          { id: "c-late5", dueDate: dueIn(-5), member: member("d@x.pt") },
        ],
      }),
    );
    const res = await service.run({}, {});
    expect(res).toMatchObject({ daysBeforeDue: 5, beforeDue: 1, overdue: 1, enqueued: 2 });
    expect(queue.add).toHaveBeenCalledWith(
      "before-due",
      { type: ReminderType.BEFORE_DUE, chargeId: "c-in5" },
      expect.objectContaining({ jobId: "BEFORE_DUE-c-in5" }),
    );
    expect(queue.add).toHaveBeenCalledWith(
      "overdue",
      { type: ReminderType.OVERDUE, chargeId: "c-late5" },
      expect.objectContaining({ jobId: "OVERDUE-c-late5" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "REMINDERS_RUN", actorUserId: null, actorRole: null }),
    );
  });

  it("running again after the emails were sent queues nothing (each reminder at most once)", async () => {
    const rows = [
      { id: "c-soon", dueDate: dueIn(1), member: member("a@x.pt") },
      { id: "c-over", dueDate: dueIn(-2), member: member("b@x.pt") },
    ];
    charges.createQueryBuilder.mockReturnValue(mockQb({ getMany: rows }));
    logs.find.mockResolvedValue([
      { chargeId: "c-soon", type: ReminderType.BEFORE_DUE, status: ReminderSendStatus.SENT },
      { chargeId: "c-over", type: ReminderType.OVERDUE, status: ReminderSendStatus.SENT },
    ]);
    const res = await service.run({}, {});
    expect(res).toMatchObject({ enqueued: 0, skippedAlreadySent: 2 });
    expect(queue.add).not.toHaveBeenCalled();
  });
});
