import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ForbiddenException, HttpException, NotFoundException } from "@nestjs/common";
import {
  Notification,
  NotificationAudience,
  NotificationChannel,
  NotificationRecipient,
  NotificationRecipientChannel as RC,
  NotificationRecipientStatus as RS,
} from "@vh/database";
import { NOTIFICATION_EMAIL_JOB, REMINDER_JOB_OPTIONS } from "../reminders/reminders.constants";
import { PUSH_NOTIFICATION_JOB } from "../push/push.constants";
import {
  assertGroupMessageAllowed,
  audienceCounts,
  canTransition,
  channelsOf,
  contactsOf,
  NotificationsService,
  variablesFor,
} from "./notifications.service";
import { mockQb } from "../testing/query-builder.mock";

const ANA = { id: "m1", fullName: "Ana Silva", email: "ana@example.com", guardianEmail: null, phone: "912345678", guardianPhone: null };
const RUI = { id: "m2", fullName: "Rui Costa", email: null, guardianEmail: "mae.rui@example.com", phone: null, guardianPhone: "+351 934 000 111" };
const ZE = { id: "m3", fullName: "Zé Sem Contactos", email: null, guardianEmail: null, phone: "123", guardianPhone: null };

describe("pure helpers", () => {
  it("contactsOf prefers the member's own contacts, then the guardian's, and normalises the phone", () => {
    expect(contactsOf(ANA)).toEqual({ id: "m1", fullName: "Ana Silva", email: "ana@example.com", phone: "+351912345678" });
    expect(contactsOf(RUI)).toEqual({ id: "m2", fullName: "Rui Costa", email: "mae.rui@example.com", phone: "+351934000111" });
    expect(contactsOf(ZE)).toEqual({ id: "m3", fullName: "Zé Sem Contactos", email: null, phone: null });
  });

  it("channelsOf", () => {
    expect(channelsOf(NotificationChannel.EMAIL)).toEqual({ email: true, whatsapp: false, group: false });
    expect(channelsOf(NotificationChannel.WHATSAPP)).toEqual({ email: false, whatsapp: true, group: false });
    expect(channelsOf(NotificationChannel.EMAIL_AND_WHATSAPP)).toEqual({ email: true, whatsapp: true, group: false });
    expect(channelsOf(NotificationChannel.WHATSAPP_GROUP)).toEqual({ email: false, whatsapp: false, group: true });
  });

  it("audienceCounts lists who has no email / no phone, per channel", () => {
    const members = [ANA, RUI, ZE].map(contactsOf);
    const both = audienceCounts(members, NotificationChannel.EMAIL_AND_WHATSAPP);
    expect(both).toMatchObject({ total: 3, email: 2, whatsapp: 2 });
    expect(both.skippedNoEmail).toEqual([{ id: "m3", fullName: "Zé Sem Contactos" }]);
    expect(both.skippedNoPhone).toEqual([{ id: "m3", fullName: "Zé Sem Contactos" }]);
    const emailOnly = audienceCounts(members, NotificationChannel.EMAIL);
    expect(emailOnly).toMatchObject({ email: 2, whatsapp: 0, skippedNoPhone: [] });
  });

  it("variablesFor formats money, periods and due dates in pt-PT", () => {
    const ana = variablesFor(
      { fullName: "Ana" },
      { remainingCents: 3500, periods: ["2026-12"], earliestDue: "2026-12-08" },
      "VH",
    );
    expect(ana).toMatchObject({
      nome: "Ana",
      periodo: "dezembro de 2026",
      vencimento: "08/12/2026",
      clube: "VH",
    });
    expect(ana.valor_em_falta).toMatch(/35,00\s*€/);
    const rui = variablesFor({ fullName: "Rui" }, undefined, "VH");
    expect(rui).toMatchObject({ nome: "Rui", periodo: "", vencimento: "", clube: "VH" });
    expect(rui.valor_em_falta).toMatch(/0,00\s*€/);
  });

  describe("canTransition (recipient status)", () => {
    it.each([
      [RS.QUEUED, RS.OPENED, true],
      [RS.QUEUED, RS.MARKED_SENT, true],
      [RS.OPENED, RS.MARKED_SENT, true],
      [RS.OPENED, RS.OPENED, true],
      [RS.MARKED_SENT, RS.QUEUED, true],
      [RS.OPENED, RS.QUEUED, true],
      [RS.QUEUED, RS.SENT, false],
      [RS.SKIPPED, RS.OPENED, false],
      [RS.SKIPPED, RS.MARKED_SENT, false],
      [RS.QUEUED, RS.FAILED, false],
    ])("WhatsApp %s → %s = %s", (from, to, ok) => {
      expect(canTransition(RC.WHATSAPP, from, to)).toBe(ok);
    });

    it("email rows are never changed by hand", () => {
      expect(canTransition(RC.EMAIL, RS.QUEUED, RS.MARKED_SENT)).toBe(false);
      expect(canTransition(RC.EMAIL, RS.FAILED, RS.QUEUED)).toBe(false);
    });
  });

  describe("group privacy rule", () => {
    it("allows a general notice with {clube}", () => {
      expect(() => assertGroupMessageAllowed("general", undefined, "Treino cancelado. {clube}")).not.toThrow();
    });

    it.each(["{nome}", "{valor_em_falta}", "{periodo}", "{vencimento}"])("rejects %s", (v) => {
      expect(() => assertGroupMessageAllowed("general", undefined, `Olá ${v}`)).toThrow(BadRequestException);
    });

    it("rejects payment templates even without variables", () => {
      expect(() => assertGroupMessageAllowed("payment_reminder", undefined, "Paguem.")).toThrow(/Aviso geral/);
    });

    it("checks the subject too", () => {
      expect(() => assertGroupMessageAllowed("general", "Para {nome}", "Olá")).toThrow(/\{nome\}/);
    });
  });
});

describe("NotificationsService", () => {
  const notifications = {
    create: vi.fn((x) => x),
    save: vi.fn(async (x) => ({ id: "n1", createdAt: new Date("2026-12-08T10:00:00Z"), ...x })),
    findOne: vi.fn(),
    find: vi.fn(),
    findAndCount: vi.fn(),
  };
  const recipients = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    update: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const siteSettings = { find: vi.fn(async () => [{ clubName: "VH Team Fighters" }]) };
  const txNotifications = { create: vi.fn((x) => x), save: vi.fn(async (x) => ({ id: "n1", ...x })) };
  const txRecipients = { create: vi.fn((x) => x), save: vi.fn(async (x) => x) };
  const manager = {
    getRepository: vi.fn((e: unknown) => (e === Notification ? txNotifications : e === NotificationRecipient ? txRecipients : undefined)),
  };
  const dataSource = {
    query: vi.fn(),
    transaction: vi.fn(async (cb: (m: unknown) => unknown) => cb(manager)),
  };
  const queue = { add: vi.fn() };
  const pushQueue = { add: vi.fn() };
  const push = { isEnabled: vi.fn(), usersWithDevicesByEmail: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn() };
  const redis = { client: null };
  let service: NotificationsService;

  /** Route dataSource.query by SQL so the order of calls does not matter. */
  function routeQueries(opts: {
    members?: unknown[];
    debts?: unknown[];
    recent?: unknown[];
    groupName?: string | null;
    /** COUNT of LEFT members for explicit memberIds (MEMBERS audience). */
    leftCount?: number;
  }) {
    dataSource.query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM "BillingSettings"')) return [{ whatsappGroupName: opts.groupName ?? null }];
      if (sql.includes('FROM "NotificationRecipient"')) return opts.recent ?? [];
      if (sql.includes('LEFT JOIN "Payment"')) return opts.debts ?? [];
      if (sql.includes("COUNT(*)") && sql.includes(`m.status = 'LEFT'`)) {
        return [{ count: opts.leftCount ?? 0 }];
      }
      if (sql.includes('FROM "Member" m')) return opts.members ?? [];
      return [];
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    push.isEnabled.mockReturnValue(false);
    push.usersWithDevicesByEmail.mockResolvedValue(new Map());
    recipients.find.mockResolvedValue([]);
    notifications.findOne.mockResolvedValue({
      id: "n1",
      createdAt: new Date(),
      channel: NotificationChannel.EMAIL,
      audienceType: NotificationAudience.UNPAID,
      audienceParams: {},
      templateKey: "payment_reminder",
      subject: "Lembrete",
      bodyTemplate: "Olá {nome}",
      emailCount: 1,
      whatsappCount: 0,
      skippedCount: 0,
      createdBy: { name: "Admin", email: "admin@example.com" },
    });
    service = new NotificationsService(
      dataSource as never,
      notifications as never,
      recipients as never,
      siteSettings as never,
      queue as never,
      modules as never,
      audit as never,
      redis as never,
      pushQueue as never,
      push as never,
    );
    service.onModuleInit();
  });

  describe("audience resolution", () => {
    it("UNPAID filters active members by open charges of enabled kinds and the period", async () => {
      routeQueries({ members: [ANA] });
      const out = await service.resolveAudience(
        { type: NotificationAudience.UNPAID, period: "2026-12" },
        { payments: true, membership: false },
      );
      expect(out.members).toHaveLength(1);
      expect(out.excludedArchivedCount).toBe(0);
      const [sql, params] = dataSource.query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain(`m.status = 'ACTIVE'`);
      expect(sql).toContain(`c.status IN ('PENDING', 'PARTIAL')`);
      expect(sql).toContain("c.period = $2");
      expect(sql).not.toContain('c."dueDate" <');
      expect(params).toEqual([["REGISTRATION", "MONTHLY"], "2026-12"]);
    });

    it("OVERDUE adds the due date before today; no period = every period", async () => {
      routeQueries({ members: [] });
      await service.resolveAudience({ type: NotificationAudience.OVERDUE }, { payments: true, membership: true });
      const [sql, params] = dataSource.query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('c."dueDate" < $2');
      expect(sql).not.toContain("c.period =");
      expect(params[0]).toEqual(["REGISTRATION", "MONTHLY", "MEMBERSHIP"]);
      expect(params[1]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("MEMBERS needs at least one id, de-duplicates them, and only keeps ACTIVE", async () => {
      routeQueries({ members: [ANA] });
      await expect(
        service.resolveAudience({ type: NotificationAudience.MEMBERS, memberIds: [] }, { payments: true, membership: false }),
      ).rejects.toThrow(/pelo menos um atleta/);
      const out = await service.resolveAudience(
        { type: NotificationAudience.MEMBERS, memberIds: ["m1", " m1 ", "m2"] },
        { payments: true, membership: false },
      );
      expect(out.members).toHaveLength(1);
      expect(out.excludedArchivedCount).toBe(0);
      const activeCall = dataSource.query.mock.calls.find(
        (c) => String(c[0]).includes(`m.status = 'ACTIVE'`) && String(c[0]).includes("ANY($1)"),
      ) as [string, unknown[]];
      expect(activeCall[0]).toContain(`m.status = 'ACTIVE'`);
      expect(activeCall[1]).toEqual([["m1", "m2"]]);
    });

    it("MEMBERS drops LEFT athletes and reports excludedArchivedCount", async () => {
      routeQueries({ members: [ANA], leftCount: 2 });
      const out = await service.resolveAudience(
        { type: NotificationAudience.MEMBERS, memberIds: ["m1", "left-1", "left-2"] },
        { payments: true, membership: false },
      );
      expect(out.members.map((m) => m.id)).toEqual(["m1"]);
      expect(out.excludedArchivedCount).toBe(2);
      const leftCall = dataSource.query.mock.calls.find((c) => String(c[0]).includes(`m.status = 'LEFT'`));
      expect(leftCall?.[1]).toEqual([["m1", "left-1", "left-2"]]);
    });

    it("MEMBERS with only LEFT athletes yields an empty audience and the archived count", async () => {
      routeQueries({ members: [], leftCount: 1 });
      const out = await service.resolveAudience(
        { type: NotificationAudience.MEMBERS, memberIds: ["left-1"] },
        { payments: true, membership: false },
      );
      expect(out.members).toEqual([]);
      expect(out.excludedArchivedCount).toBe(1);
    });

    it("MODALITIES only takes active athletes with an active enrolment in those modalities", async () => {
      routeQueries({ members: [] });
      await service.resolveAudience(
        { type: NotificationAudience.MODALITIES, modalityIds: ["mod-1"] },
        { payments: true, membership: false },
      );
      const [sql] = dataSource.query.mock.calls[0] as [string];
      expect(sql).toContain('m."isAthlete" = true');
      expect(sql).toContain(`m.status = 'ACTIVE'`);
      expect(sql).toContain('mm."endedAt" IS NULL');
      await expect(
        service.resolveAudience({ type: NotificationAudience.MODALITIES }, { payments: true, membership: false }),
      ).rejects.toThrow(/modalidade/);
    });

    it("ACTIVE_ATHLETES and a too-large audience", async () => {
      routeQueries({ members: Array.from({ length: 1001 }, (_, i) => ({ ...ANA, id: `m${i}` })) });
      await expect(
        service.resolveAudience({ type: NotificationAudience.ACTIVE_ATHLETES }, { payments: true, membership: false }),
      ).rejects.toThrow(/mais de 1000 pessoas/);
    });

    it("debtsFor sums what is left of each open charge, with periods and the earliest due date", async () => {
      routeQueries({
        debts: [
          { memberId: "m1", period: "2026-11", dueDate: "2026-11-08", remainingCents: "1500" },
          { memberId: "m1", period: "2026-12", dueDate: "2026-12-08", remainingCents: 3500 },
          { memberId: "m2", period: "2026-12", dueDate: "2026-12-08", remainingCents: "0" },
        ],
      });
      const out = await service.debtsFor(["m1", "m2"], { type: NotificationAudience.ACTIVE_ATHLETES }, { payments: true, membership: false });
      expect(out.get("m1")).toEqual({ remainingCents: 5000, periods: ["2026-11", "2026-12"], earliestDue: "2026-11-08" });
      expect(out.has("m2")).toBe(false);
    });
  });

  describe("preview", () => {
    it("returns counts, the people without a contact and a sample for one real recipient", async () => {
      routeQueries({
        members: [ANA, ZE],
        debts: [{ memberId: "m1", period: "2026-12", dueDate: "2026-12-08", remainingCents: 3500 }],
      });
      const out = await service.preview({
        channel: NotificationChannel.EMAIL_AND_WHATSAPP,
        audience: { type: NotificationAudience.UNPAID, period: "2026-12" },
        templateKey: "payment_reminder",
        subject: "Lembrete {clube}",
        body: "Olá {nome}, faltam {valor_em_falta} de {periodo}.",
      });
      expect(out.counts).toMatchObject({ total: 2, email: 1, whatsapp: 1 });
      expect(out.counts.skippedNoEmail).toEqual([{ id: "m3", fullName: "Zé Sem Contactos" }]);
      expect(out.sample).toMatchObject({
        fullName: "Ana Silva",
        subject: "Lembrete VH Team Fighters",
      });
      expect(out.sample?.body).toMatch(/Olá Ana Silva, faltam 35,00\s*€ de dezembro de 2026\./);
      expect(out.emailAvailable).toBe(true);
      expect(queue.add).not.toHaveBeenCalled();
    });

    it("preview reports excludedArchivedCount when explicit IDs include LEFT athletes", async () => {
      routeQueries({ members: [ANA], leftCount: 1 });
      const out = await service.preview({
        channel: NotificationChannel.WHATSAPP,
        audience: { type: NotificationAudience.MEMBERS, memberIds: ["m1", "left-1"] },
      });
      expect(out.excludedArchivedCount).toBe(1);
      expect(out.counts.total).toBe(1);
      expect(out.recipients.map((r) => r.id)).toEqual(["m1"]);
    });

    it("warns about people who got a payment notice for the same period in the last 24 h", async () => {
      routeQueries({ members: [ANA], recent: [{ memberId: "m1", createdAt: "2026-12-08T09:00:00Z" }] });
      const out = await service.preview({
        channel: NotificationChannel.EMAIL,
        audience: { type: NotificationAudience.UNPAID, period: "2026-12" },
      });
      expect(out.duplicates).toEqual([{ memberId: "m1", fullName: "Ana Silva", sentAt: "2026-12-08T09:00:00.000Z" }]);
      const call = dataSource.query.mock.calls.find((c) => String(c[0]).includes('FROM "NotificationRecipient"'))!;
      expect(call[0]).toContain(`IS NOT DISTINCT FROM $4`);
      expect((call[1] as unknown[])[3]).toBe("2026-12");
      const since = (call[1] as unknown[])[1] as Date;
      expect(Date.now() - since.getTime()).toBeGreaterThanOrEqual(24 * 3600 * 1000 - 1000);
    });

    it("no duplicate check for a general notice to active athletes", async () => {
      routeQueries({ members: [ANA] });
      const out = await service.preview({
        channel: NotificationChannel.EMAIL,
        audience: { type: NotificationAudience.ACTIVE_ATHLETES },
        templateKey: "general",
      });
      expect(out.duplicates).toEqual([]);
    });

    it("says when email sending is off", async () => {
      routeQueries({ members: [] });
      modules.isEnabled.mockImplementation(async (k: string) => k !== "email_reminders");
      const out = await service.preview({ channel: NotificationChannel.WHATSAPP, audience: { type: NotificationAudience.ACTIVE_ATHLETES } });
      expect(out.emailAvailable).toBe(false);
    });

    it("group preview flags per-athlete variables and renders only {clube}", async () => {
      routeQueries({ groupName: "VH Atletas" });
      const out = await service.preview({
        channel: NotificationChannel.WHATSAPP_GROUP,
        audience: { type: NotificationAudience.WHATSAPP_GROUP },
        templateKey: "general",
        body: "Olá {nome}! {clube}",
      });
      expect(out.perAthleteVariables).toEqual(["nome"]);
      expect(out.whatsappGroupName).toBe("VH Atletas");
      expect(out.sample?.body).toBe("Olá {nome}! VH Team Fighters");
    });

    it("needs a billing module", async () => {
      modules.isEnabled.mockResolvedValue(false);
      await expect(
        service.preview({ channel: NotificationChannel.EMAIL, audience: { type: NotificationAudience.ACTIVE_ATHLETES } }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("create", () => {
    const base = {
      channel: NotificationChannel.EMAIL_AND_WHATSAPP,
      audience: { type: NotificationAudience.UNPAID, period: "2026-12" },
      templateKey: "payment_reminder",
      subject: "Lembrete - {clube}",
      body: "Olá {nome}, tem {valor_em_falta} por pagar ({periodo}, vence a {vencimento}).",
    };

    it("stores one row per person and channel, renders each message, and queues one email job per recipient", async () => {
      routeQueries({
        members: [ANA, RUI, ZE],
        debts: [
          { memberId: "m1", period: "2026-12", dueDate: "2026-12-08", remainingCents: 3500 },
          { memberId: "m2", period: "2026-12", dueDate: "2026-12-08", remainingCents: 1000 },
        ],
      });
      recipients.find.mockImplementation(async (opts: { where?: { status?: string } }) =>
        opts?.where?.status === RS.QUEUED ? [{ id: "r-ana-email" }, { id: "r-rui-email" }] : [],
      );
      await service.create(base, { id: "u1", role: "ADMIN" });

      const saved = txRecipients.save.mock.calls[0][0] as Array<Record<string, unknown>>;
      expect(saved).toHaveLength(6);
      const ana = saved.filter((r) => r.memberId === "m1");
      expect(ana.map((r) => [r.channel, r.status, r.destination])).toEqual([
        [RC.EMAIL, RS.QUEUED, "ana@example.com"],
        [RC.WHATSAPP, RS.QUEUED, "+351912345678"],
      ]);
      expect(ana[0].renderedBody).toMatch(
        /Olá Ana Silva, tem 35,00\s*€ por pagar \(dezembro de 2026, vence a 08\/12\/2026\)\./,
      );
      expect(ana[0].renderedSubject).toBe("Lembrete - VH Team Fighters");
      expect(ana[1].renderedSubject).toBeNull();
      const ze = saved.filter((r) => r.memberId === "m3");
      expect(ze.map((r) => [r.channel, r.status, r.error])).toEqual([
        [RC.EMAIL, RS.SKIPPED, "Sem email"],
        [RC.WHATSAPP, RS.SKIPPED, "Sem telefone válido"],
      ]);
      expect(saved.every((r) => r.notificationId === "n1")).toBe(true);

      const header = txNotifications.save.mock.calls[0][0] as Record<string, unknown>;
      expect(header).toMatchObject({
        emailCount: 2,
        whatsappCount: 2,
        skippedCount: 2,
        audienceParams: { period: "2026-12" },
        createdByUserId: "u1",
      });

      expect(queue.add).toHaveBeenCalledTimes(2);
      expect(queue.add).toHaveBeenCalledWith(
        NOTIFICATION_EMAIL_JOB,
        { recipientId: "r-ana-email" },
        { ...REMINDER_JOB_OPTIONS, jobId: "notification-r-ana-email" },
      );
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "NOTIFICATION_CREATED" }));
    });

    it("one athlete from the payments row («Ambos»): exactly one email job and one wa.me item", async () => {
      routeQueries({
        members: [ANA],
        debts: [{ memberId: "m1", period: "2026-12", dueDate: "2026-12-08", remainingCents: 3500 }],
      });
      recipients.find.mockImplementation(async (opts: { where?: { status?: string } }) =>
        opts?.where?.status === RS.QUEUED ? [{ id: "r-ana-email" }] : [],
      );
      const created = await service.create(
        { ...base, audience: { type: NotificationAudience.MEMBERS, memberIds: ["m1", "m1"] } },
        { id: "u1", role: "ADMIN" },
      );
      expect(created.excludedArchivedCount).toBe(0);

      const saved = txRecipients.save.mock.calls[0][0] as Array<Record<string, unknown>>;
      expect(saved.map((r) => [r.memberId, r.channel, r.status])).toEqual([
        ["m1", RC.EMAIL, RS.QUEUED],
        ["m1", RC.WHATSAPP, RS.QUEUED],
      ]);
      expect(String(saved[1].renderedBody)).toMatch(/35,00\s*€/);
      expect(queue.add).toHaveBeenCalledTimes(1);
      expect(queue.add).toHaveBeenCalledWith(
        NOTIFICATION_EMAIL_JOB,
        { recipientId: "r-ana-email" },
        expect.objectContaining({ jobId: "notification-r-ana-email" }),
      );
      const header = txNotifications.save.mock.calls[0][0] as Record<string, unknown>;
      expect(header).toMatchObject({ emailCount: 1, whatsappCount: 1, skippedCount: 0, audienceParams: { memberIds: ["m1"] } });

      // The WhatsApp item becomes one wa.me link in the detail.
      recipients.find.mockResolvedValue([
        {
          id: "r-ana-wa",
          memberId: "m1",
          member: { fullName: "Ana Silva" },
          channel: RC.WHATSAPP,
          status: RS.QUEUED,
          destination: "+351912345678",
          renderedBody: saved[1].renderedBody,
        },
      ]);
      const out = await service.detail("n1");
      expect(out.recipients).toHaveLength(1);
      expect(out.recipients[0].whatsappLink).toMatch(/^https:\/\/wa\.me\/351912345678\?text=/);
    });

    it("create skips LEFT among explicit memberIds and still notifies ACTIVE ones", async () => {
      routeQueries({
        members: [ANA],
        leftCount: 1,
        debts: [{ memberId: "m1", period: "2026-12", dueDate: "2026-12-08", remainingCents: 3500 }],
      });
      recipients.find.mockImplementation(async (opts: { where?: { status?: string } }) =>
        opts?.where?.status === RS.QUEUED ? [{ id: "r-ana-email" }] : [],
      );
      const created = await service.create(
        {
          ...base,
          audience: { type: NotificationAudience.MEMBERS, memberIds: ["m1", "left-1"] },
        },
        { id: "u1", role: "ADMIN" },
      );
      expect(created.excludedArchivedCount).toBe(1);
      const saved = txRecipients.save.mock.calls[0][0] as Array<Record<string, unknown>>;
      expect(saved.every((r) => r.memberId === "m1")).toBe(true);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({ excludedArchivedCount: 1 }),
        }),
      );
    });

    it("create refuses when every explicit memberId is LEFT", async () => {
      routeQueries({ members: [], leftCount: 2 });
      await expect(
        service.create(
          { ...base, audience: { type: NotificationAudience.MEMBERS, memberIds: ["left-1", "left-2"] } },
          { id: "u1", role: "ADMIN" },
        ),
      ).rejects.toThrow(/Não há destinatários/);
      expect(txNotifications.save).not.toHaveBeenCalled();
    });

    it("WhatsApp only queues no email job", async () => {
      routeQueries({ members: [ANA] });
      await service.create({ ...base, channel: NotificationChannel.WHATSAPP, subject: undefined }, { id: "u1" });
      expect(queue.add).not.toHaveBeenCalled();
      const saved = txRecipients.save.mock.calls[0][0] as Array<Record<string, unknown>>;
      expect(saved.map((r) => r.channel)).toEqual([RC.WHATSAPP]);
    });

    describe("«Notificação na app»", () => {
      beforeEach(() => {
        push.isEnabled.mockReturnValue(true);
        push.usersWithDevicesByEmail.mockResolvedValue(new Map([["ana@example.com", ["u-ana"]]]));
      });

      it("preview counts only members whose contact email has a device", async () => {
        routeQueries({ members: [ANA, RUI] });
        const out = await service.preview({ ...base, push: true });
        expect(out.pushAvailable).toBe(true);
        expect(out.counts.push).toBe(1);
        expect(out.recipients.map((r) => [r.id, r.hasPush])).toEqual([
          ["m1", true],
          ["m2", false],
        ]);
        expect(push.usersWithDevicesByEmail).toHaveBeenCalledWith(["ana@example.com", "mae.rui@example.com"]);
        const unticked = await service.preview(base);
        expect(unticked.counts.push).toBe(0);
        expect(unticked.pushReachable).toBe(1);
      });

      it("adds one push row and one push job per reachable member, never a skip", async () => {
        routeQueries({ members: [ANA, RUI] });
        recipients.find.mockImplementation(async (opts: { where?: { channel?: string } }) =>
          opts?.where?.channel === RC.PUSH ? [{ id: "r-ana-push" }] : [],
        );
        await service.create({ ...base, channel: NotificationChannel.WHATSAPP, subject: undefined, push: true }, { id: "u1" });
        const saved = txRecipients.save.mock.calls[0][0] as Array<Record<string, unknown>>;
        expect(saved.map((r) => [r.memberId, r.channel, r.status])).toEqual([
          ["m1", RC.WHATSAPP, RS.QUEUED],
          ["m1", RC.PUSH, RS.QUEUED],
          ["m2", RC.WHATSAPP, RS.QUEUED],
        ]);
        expect(saved[1]).toMatchObject({ destination: "ana@example.com", renderedSubject: "Lembrete de pagamento" });
        expect(pushQueue.add).toHaveBeenCalledTimes(1);
        expect(pushQueue.add).toHaveBeenCalledWith(
          PUSH_NOTIFICATION_JOB,
          { recipientId: "r-ana-push" },
          expect.objectContaining({ jobId: "push-r-ana-push" }),
        );
        expect(queue.add).not.toHaveBeenCalled();
        expect(txNotifications.save.mock.calls[0][0]).toMatchObject({ skippedCount: 0 });
      });

      it("without the option, or for the group, nothing goes to the push queue", async () => {
        routeQueries({ members: [ANA] });
        await service.create({ ...base, channel: NotificationChannel.WHATSAPP, subject: undefined }, { id: "u1" });
        expect(push.usersWithDevicesByEmail).not.toHaveBeenCalled();
        expect(pushQueue.add).not.toHaveBeenCalled();
      });

      it("refuses the option when push is not configured", async () => {
        push.isEnabled.mockReturnValue(false);
        routeQueries({ members: [ANA] });
        await expect(
          service.create({ ...base, channel: NotificationChannel.WHATSAPP, subject: undefined, push: true }, { id: "u1" }),
        ).rejects.toThrow(/não estão configuradas/);
      });
    });

    it("refuses email while email sending is off", async () => {
      modules.isEnabled.mockImplementation(async (k: string) => k !== "email_reminders");
      await expect(service.create(base, { id: "u1" })).rejects.toThrow(/envio de emails está desativado/);
    });

    it("needs a subject for email and a body", async () => {
      await expect(service.create({ ...base, subject: " " }, { id: "u1" })).rejects.toThrow(/assunto/);
      await expect(service.create({ ...base, body: "  " }, { id: "u1" })).rejects.toThrow(/mensagem/);
    });

    it("rejects unknown variables", async () => {
      await expect(service.create({ ...base, body: "Olá {nom}" }, { id: "u1" })).rejects.toThrow(/\{nom\}/);
    });

    it("rejects an empty audience", async () => {
      routeQueries({ members: [] });
      await expect(service.create(base, { id: "u1" })).rejects.toThrow(/Não há destinatários/);
    });

    it("group channel: API rejects per-athlete variables (privacy)", async () => {
      routeQueries({});
      for (const v of ["{nome}", "{valor_em_falta}", "{periodo}", "{vencimento}"]) {
        await expect(
          service.create(
            {
              channel: NotificationChannel.WHATSAPP_GROUP,
              audience: { type: NotificationAudience.WHATSAPP_GROUP },
              templateKey: "general",
              body: `Aviso ${v}`,
            },
            { id: "u1" },
          ),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(notifications.save).not.toHaveBeenCalled();
    });

    it("group channel: stores the notice without recipients and returns the share link", async () => {
      routeQueries({});
      notifications.findOne.mockResolvedValue({
        id: "n1",
        createdAt: new Date(),
        channel: NotificationChannel.WHATSAPP_GROUP,
        audienceType: NotificationAudience.WHATSAPP_GROUP,
        audienceParams: {},
        templateKey: "general",
        subject: null,
        bodyTemplate: "Treino cancelado. {clube}",
        emailCount: 0,
        whatsappCount: 0,
        skippedCount: 0,
      });
      const out = await service.create(
        {
          channel: NotificationChannel.WHATSAPP_GROUP,
          audience: { type: NotificationAudience.WHATSAPP_GROUP },
          templateKey: "general",
          body: "Treino cancelado. {clube}",
        },
        { id: "u1" },
      );
      expect(notifications.save).toHaveBeenCalledWith(
        expect.objectContaining({ audienceType: NotificationAudience.WHATSAPP_GROUP, subject: null }),
      );
      expect(txRecipients.save).not.toHaveBeenCalled();
      expect(out.groupMessage).toBe("Treino cancelado. VH Team Fighters");
      expect(out.groupShareLink).toBe("https://wa.me/?text=Treino%20cancelado.%20VH%20Team%20Fighters");
    });

    it("is rate-limited per admin", async () => {
      routeQueries({ members: [ANA] });
      for (let i = 0; i < 10; i++) {
        await service.create({ ...base, channel: NotificationChannel.WHATSAPP }, { id: "u-limit" });
      }
      const err = await service
        .create({ ...base, channel: NotificationChannel.WHATSAPP }, { id: "u-limit" })
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(429);
      // Another admin is not affected.
      await expect(service.create({ ...base, channel: NotificationChannel.WHATSAPP }, { id: "u-other" })).resolves.toBeTruthy();
    });
  });

  describe("detail, list and recipient status", () => {
    it("detail builds the wa.me link from the stored phone and personalised text", async () => {
      routeQueries({});
      recipients.find.mockResolvedValue([
        {
          id: "r1",
          memberId: "m1",
          member: { fullName: "Ana" },
          channel: RC.WHATSAPP,
          status: RS.QUEUED,
          destination: "+351912345678",
          renderedSubject: null,
          renderedBody: "Olá Ana",
          error: null,
          sentAt: null,
          openedAt: null,
        },
        {
          id: "r2",
          memberId: "m1",
          member: { fullName: "Ana" },
          channel: RC.EMAIL,
          status: RS.SENT,
          destination: "ana@example.com",
          renderedSubject: "Lembrete",
          renderedBody: "Olá Ana",
          error: null,
          sentAt: new Date(),
          openedAt: null,
        },
      ]);
      const out = await service.detail("n1");
      expect(out.recipients[0].whatsappLink).toBe("https://wa.me/351912345678?text=Ol%C3%A1%20Ana");
      expect(out.recipients[1].whatsappLink).toBeNull();
      expect(out.createdBy).toBe("Admin");
      expect(out.templateLabel).toBe("Lembrete de pagamento");
    });

    it("detail 404s for an unknown id", async () => {
      notifications.findOne.mockResolvedValue(null);
      await expect(service.detail("nope")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("list adds how many WhatsApp messages are still to send", async () => {
      notifications.findAndCount.mockResolvedValue([
        [{ id: "n1", createdAt: new Date(), channel: NotificationChannel.WHATSAPP, audienceType: NotificationAudience.UNPAID, audienceParams: {}, templateKey: "payment_reminder", subject: null, emailCount: 0, whatsappCount: 3, skippedCount: 0 }],
        1,
      ]);
      recipients.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [{ notificationId: "n1", pending: "2" }] }));
      const out = await service.list(1, 500);
      expect(out.limit).toBe(100);
      expect(out.items[0]).toMatchObject({ id: "n1", whatsappPending: 2, whatsappCount: 3 });
    });

    it("marks a WhatsApp recipient opened, then sent (with audit)", async () => {
      recipients.findOneBy.mockResolvedValue({ id: "r1", notificationId: "n1", memberId: "m1", channel: RC.WHATSAPP, status: RS.QUEUED, openedAt: null });
      const opened = await service.updateRecipientStatus("n1", "r1", RS.OPENED, { id: "u1" });
      expect(opened.status).toBe(RS.OPENED);
      expect(recipients.update).toHaveBeenCalledWith({ id: "r1" }, expect.objectContaining({ status: RS.OPENED, openedAt: expect.any(Date) }));
      expect(audit.record).not.toHaveBeenCalled();

      recipients.findOneBy.mockResolvedValue({ id: "r1", notificationId: "n1", memberId: "m1", channel: RC.WHATSAPP, status: RS.OPENED, openedAt: new Date() });
      await service.updateRecipientStatus("n1", "r1", RS.MARKED_SENT, { id: "u1" });
      expect(recipients.update).toHaveBeenLastCalledWith({ id: "r1" }, expect.objectContaining({ status: RS.MARKED_SENT, sentAt: expect.any(Date) }));
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "NOTIFICATION_WHATSAPP_MARKED_SENT" }));
    });

    it("refuses manual changes to email rows and skipped rows", async () => {
      recipients.findOneBy.mockResolvedValue({ id: "r2", channel: RC.EMAIL, status: RS.QUEUED });
      await expect(service.updateRecipientStatus("n1", "r2", RS.MARKED_SENT, {})).rejects.toThrow(/automaticamente/);
      recipients.findOneBy.mockResolvedValue({ id: "r3", channel: RC.WHATSAPP, status: RS.SKIPPED });
      await expect(service.updateRecipientStatus("n1", "r3", RS.OPENED, {})).rejects.toBeInstanceOf(BadRequestException);
      recipients.findOneBy.mockResolvedValue(null);
      await expect(service.updateRecipientStatus("n1", "rx", RS.OPENED, {})).rejects.toBeInstanceOf(NotFoundException);
    });

    it("recentForAssistant returns summaries only", async () => {
      notifications.find.mockResolvedValue([
        { id: "n1", createdAt: new Date(), channel: NotificationChannel.EMAIL, audienceType: NotificationAudience.UNPAID, audienceParams: {}, templateKey: "general", subject: "S", emailCount: 1, whatsappCount: 0, skippedCount: 0 },
      ]);
      const out = await service.recentForAssistant(99);
      expect(notifications.find).toHaveBeenCalledWith(expect.objectContaining({ take: 20 }));
      expect(out[0]).not.toHaveProperty("bodyTemplate");
    });
  });
});
