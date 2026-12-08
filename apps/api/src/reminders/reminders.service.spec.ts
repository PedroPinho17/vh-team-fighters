import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChargeKind, MemberStatus, ReminderSendStatus, ReminderType } from "@vh/database";
import { addDaysUtc, RemindersService } from "./reminders.service";
import { buildReminderEmail, escapeHtml, formatDatePt, formatEurosPt } from "./reminder-email";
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
    expect(formatEurosPt(3050)).toBe("30,50 €");
    expect(formatDatePt("2026-03-08")).toBe("08/03/2026");
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  });

  it("builds BEFORE_DUE, OVERDUE and RECEIPT copy without emojis, escaping HTML", () => {
    const before = buildReminderEmail({ ...base, type: ReminderType.BEFORE_DUE });
    expect(before.subject).toContain("08/03/2026");
    expect(before.text).toContain("vence a 08/03/2026");
    expect(before.html).toContain("Ana &lt;b&gt;");

    const overdue = buildReminderEmail({ ...base, type: ReminderType.OVERDUE });
    expect(overdue.subject).toMatch(/atraso/);
    expect(overdue.text).toContain("em atraso desde 08/03/2026");

    const partial = buildReminderEmail({
      ...base,
      type: ReminderType.RECEIPT,
      amountCents: 1000,
      remainingCents: 2000,
    });
    expect(partial.text).toContain("pagamento de 10,00 €");
    expect(partial.text).toContain("20,00 €");

    const full = buildReminderEmail({
      ...base,
      type: ReminderType.RECEIPT,
      kind: ChargeKind.MEMBERSHIP,
      remainingCents: 0,
    });
    expect(full.text).toContain("quota de sócio");
    expect(full.text).toContain("totalmente regularizada");

    for (const mail of [before, overdue, partial, full]) {
      expect(/\p{Extended_Pictographic}/u.test(mail.text + mail.html)).toBe(false);
    }
  });
});

describe("RemindersService.run", () => {
  const charges = { createQueryBuilder: vi.fn() };
  const logs = { find: vi.fn() };
  const queue = { add: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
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
});
