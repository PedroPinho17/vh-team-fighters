import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { BadRequestException, HttpException, ServiceUnavailableException } from "@nestjs/common";
import { NotificationRecipientChannel as RC, NotificationRecipientStatus as RS } from "@vh/database";

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock("web-push", () => ({ default: { sendNotification }, sendNotification }));

import { isAllowedPushEndpoint, vapidConfig, vapidProblem } from "./push.config";
import { PushSender } from "./push-sender";
import { clampPayload, deviceLabel, PushService } from "./push.service";
import { PushNotificationsProcessor } from "./push.processor";
import { PUSH_BODY_MAX } from "./push.constants";

// Shape-valid fake keys (base64url, right lengths); never real secrets.
const VAPID = {
  VAPID_PUBLIC_KEY: "B" + "A".repeat(86),
  VAPID_PRIVATE_KEY: "C".repeat(43),
  VAPID_SUBJECT: "mailto:geral@vhteamfighters.pt",
};
const FCM = "https://fcm.googleapis.com/fcm/send/abc123";
const MOZ = "https://updates.push.services.mozilla.com/wpush/v2/xyz";

function setVapid(on: boolean) {
  for (const [k, v] of Object.entries(VAPID)) {
    if (on) process.env[k] = v;
    else delete process.env[k];
  }
}

function pushError(statusCode: number) {
  return Object.assign(new Error(`Received unexpected response code ${statusCode}`), { statusCode });
}

describe("push config", () => {
  it("needs all three VAPID variables, valid", () => {
    expect(vapidConfig({ ...VAPID })).toEqual({
      publicKey: VAPID.VAPID_PUBLIC_KEY,
      privateKey: VAPID.VAPID_PRIVATE_KEY,
      subject: VAPID.VAPID_SUBJECT,
    });
    expect(vapidConfig({})).toBeNull();
    expect(vapidConfig({ ...VAPID, VAPID_PRIVATE_KEY: "" })).toBeNull();
    expect(vapidConfig({ ...VAPID, VAPID_SUBJECT: "geral@vhteamfighters.pt" })).toBeNull();
    expect(vapidConfig({ ...VAPID, VAPID_SUBJECT: "https://vhteamfighters.pt" })).not.toBeNull();
    expect(vapidConfig({ ...VAPID, VAPID_PUBLIC_KEY: "not a key" })).toBeNull();
  });

  it("explains why it is off without printing keys", () => {
    expect(vapidProblem({})).toMatch(/not set/);
    expect(vapidProblem({ VAPID_PUBLIC_KEY: VAPID.VAPID_PUBLIC_KEY })).toMatch(/partly set/);
    const msg = vapidProblem({ ...VAPID, VAPID_SUBJECT: "nope" }) ?? "";
    expect(msg).toMatch(/invalid/);
    expect(msg).not.toContain(VAPID.VAPID_PRIVATE_KEY);
    expect(vapidProblem({ ...VAPID })).toBeNull();
  });

  it("only allows the browsers' push services over https", () => {
    expect(isAllowedPushEndpoint(FCM)).toBe(true);
    expect(isAllowedPushEndpoint(MOZ)).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/QGx")).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-db5p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.example.com/fcm.googleapis.com")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com.evil.com/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://127.0.0.1/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isAllowedPushEndpoint("nope")).toBe(false);
  });

  it("labels devices and trims payloads for lock screens", () => {
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/131.0 Safari/537.36")).toBe("Chrome · Windows");
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Version/17.0 Mobile Safari/604.1")).toBe("Safari · iOS");
    expect(deviceLabel(null)).toBe("Browser");
    const p = clampPayload({ title: "t", body: "a ".repeat(400), url: "https://evil.example.com" });
    expect(p.body.length).toBeLessThanOrEqual(PUSH_BODY_MAX);
    expect(p.url).toBe("/admin");
    expect(clampPayload({ title: "t", body: "b", url: "//evil.example.com" }).url).toBe("/admin");
    expect(clampPayload({ title: "t", body: "b", url: "/admin/perfil" }).url).toBe("/admin/perfil");
  });
});

describe("PushService", () => {
  type Row = { id: string; userId: string; endpoint: string; p256dh: string; auth: string; userAgent: string | null; createdAt: Date; lastUsedAt: Date | null };
  let rows: Row[];
  const subscriptions = {
    find: vi.fn(async (opts?: { where?: { userId?: unknown } }) => {
      const w = opts?.where?.userId;
      if (w && typeof w === "object" && "_value" in (w as object)) {
        const ids = (w as { _value: string[] })._value;
        return rows.filter((r) => ids.includes(r.userId));
      }
      return w ? rows.filter((r) => r.userId === w) : rows;
    }),
    findOne: vi.fn(async ({ where }: { where: { endpoint: string } }) => rows.find((r) => r.endpoint === where.endpoint) ?? null),
    create: vi.fn((x) => x),
    save: vi.fn(async (x: Omit<Row, "id" | "createdAt">) => {
      const row = { id: `s${rows.length + 1}`, createdAt: new Date(), ...x } as Row;
      rows.push(row);
      return row;
    }),
    update: vi.fn(async ({ id }: { id: string }, patch: Partial<Row>) => {
      const row = rows.find((r) => r.id === id);
      if (row) Object.assign(row, patch);
      return { affected: row ? 1 : 0 };
    }),
    delete: vi.fn(async (where: Record<string, unknown>) => {
      const before = rows.length;
      rows = rows.filter((r) => {
        if (where.id && typeof where.id === "object") return !(where.id as { _value: string[] })._value.includes(r.id);
        return !Object.entries(where).every(([k, v]) => (r as Record<string, unknown>)[k] === v);
      });
      return { affected: before - rows.length };
    }),
  };
  const dataSource = { query: vi.fn() };
  const redis = { client: null };
  let service: PushService;

  beforeEach(() => {
    vi.clearAllMocks();
    setVapid(true);
    rows = [];
    sendNotification.mockResolvedValue({ statusCode: 201 });
    service = new PushService(subscriptions as never, dataSource as never, new PushSender(), redis as never);
    service.onModuleInit();
  });

  afterEach(() => setVapid(false));

  const sub = (endpoint = FCM) => ({ endpoint, keys: { p256dh: "BPk-" + "a".repeat(80), auth: "x".repeat(22) } });

  it("status says off and gives no key when VAPID is missing", async () => {
    setVapid(false);
    expect(await service.status("u1")).toEqual({ enabled: false, publicKey: null, devices: [] });
    expect(service.isEnabled()).toBe(false);
    await expect(service.subscribe("u1", sub(), null)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service.sendTest("u1")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("subscribe stores the device for the session user and lists it", async () => {
    const out = await service.subscribe("u1", sub(), "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: "u1", endpoint: FCM, lastUsedAt: null });
    expect(out.enabled).toBe(true);
    expect(out.publicKey).toBe(VAPID.VAPID_PUBLIC_KEY);
    expect(out.devices).toEqual([expect.objectContaining({ label: "Chrome · Windows", endpoint: FCM })]);
  });

  it("the same browser subscribing under another account moves to that account (endpoint is unique)", async () => {
    await service.subscribe("u1", sub(), null);
    await service.subscribe("u2", sub(), null);
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe("u2");
  });

  it("rejects endpoints that are not a known push service", async () => {
    await expect(service.subscribe("u1", sub("https://attacker.example.com/hook"), null)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(rows).toHaveLength(0);
  });

  it("keeps at most 10 devices per user, dropping the least recently used", async () => {
    for (let i = 0; i < 11; i += 1) await service.subscribe("u1", sub(`${FCM}-${i}`), null);
    expect(rows).toHaveLength(10);
    expect(rows.some((r) => r.endpoint === `${FCM}-0`)).toBe(false);
  });

  it("unsubscribe only removes the caller's own device", async () => {
    await service.subscribe("u1", sub(), null);
    expect(await service.unsubscribe("u2", FCM)).toEqual({ removed: 0 });
    expect(rows).toHaveLength(1);
    expect(await service.unsubscribe("u1", FCM)).toEqual({ removed: 1 });
    expect(rows).toHaveLength(0);
  });

  it("test push goes to every device of the user and records lastUsedAt", async () => {
    await service.subscribe("u1", sub(FCM), null);
    await service.subscribe("u1", sub(MOZ), null);
    await service.subscribe("u2", sub(`${FCM}-other`), null);
    const res = await service.sendTest("u1");
    expect(res).toEqual({ sent: 2, failed: 0, removed: 0, errors: [] });
    expect(sendNotification).toHaveBeenCalledTimes(2);
    const [target, body, opts] = sendNotification.mock.calls[0];
    expect(target).toEqual({ endpoint: FCM, keys: { p256dh: rows[0].p256dh, auth: rows[0].auth } });
    expect(JSON.parse(body)).toMatchObject({ title: "VH Team Fighters", url: "/admin/perfil" });
    expect(opts.vapidDetails).toEqual({
      subject: VAPID.VAPID_SUBJECT,
      publicKey: VAPID.VAPID_PUBLIC_KEY,
      privateKey: VAPID.VAPID_PRIVATE_KEY,
    });
    expect(rows.filter((r) => r.userId === "u1").every((r) => r.lastUsedAt instanceof Date)).toBe(true);
  });

  it.each([410, 404])("removes a device whose push service answers %s", async (code) => {
    await service.subscribe("u1", sub(FCM), null);
    await service.subscribe("u1", sub(MOZ), null);
    sendNotification.mockImplementation(async ({ endpoint }: { endpoint: string }) => {
      if (endpoint === MOZ) throw pushError(code);
      return { statusCode: 201 };
    });
    const res = await service.sendTest("u1");
    expect(res).toMatchObject({ sent: 1, removed: 1, failed: 0 });
    expect(rows.map((r) => r.endpoint)).toEqual([FCM]);
  });

  it("keeps a device on a temporary error (5xx) and reports it", async () => {
    await service.subscribe("u1", sub(), null);
    sendNotification.mockRejectedValue(pushError(503));
    const res = await service.sendTest("u1");
    expect(res).toEqual({ sent: 0, failed: 1, removed: 0, errors: ["HTTP 503"] });
    expect(rows).toHaveLength(1);
  });

  it("test needs a device and is rate-limited", async () => {
    await expect(service.sendTest("u1")).rejects.toBeInstanceOf(BadRequestException);
    await service.subscribe("u1", sub(), null);
    for (let i = 0; i < 4; i += 1) await service.sendTest("u1");
    await expect(service.sendTest("u1")).rejects.toBeInstanceOf(HttpException);
  });

  it("usersWithDevicesByEmail matches active backoffice users by email, case-insensitively", async () => {
    dataSource.query.mockResolvedValue([{ email: "ana@example.com", id: "u1" }]);
    const map = await service.usersWithDevicesByEmail(["Ana@Example.com ", "", "ana@example.com"]);
    expect(map.get("ana@example.com")).toEqual(["u1"]);
    const [sql, params] = dataSource.query.mock.calls[0];
    expect(sql).toContain("u.active = true");
    expect(sql).toContain("u.role <> 'NONE'");
    expect(sql).toContain('"push_subscription"');
    expect(params).toEqual([["ana@example.com"]]);
    setVapid(false);
    dataSource.query.mockClear();
    expect((await service.usersWithDevicesByEmail(["ana@example.com"])).size).toBe(0);
    expect(dataSource.query).not.toHaveBeenCalled();
  });
});

describe("PushNotificationsProcessor (web-push mocked)", () => {
  const recipients = { findOneBy: vi.fn(), update: vi.fn() };
  const push = {
    isEnabled: vi.fn(() => true),
    usersWithDevicesByEmail: vi.fn(),
    sendToUsers: vi.fn(),
  };
  let processor: PushNotificationsProcessor;
  const job = (attemptsMade = 0) => ({ data: { recipientId: "r1" }, attemptsMade, opts: { attempts: 4 } }) as never;
  const row = (over: Record<string, unknown> = {}) => ({
    id: "r1",
    notificationId: "n1",
    channel: RC.PUSH,
    status: RS.QUEUED,
    destination: "ana@example.com",
    renderedSubject: "Pagamento em falta",
    renderedBody: "Olá Ana, faltam 25,00 €.",
    ...over,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    processor = new PushNotificationsProcessor(recipients as never, push as never);
    push.isEnabled.mockReturnValue(true);
    push.usersWithDevicesByEmail.mockResolvedValue(new Map([["ana@example.com", ["u1"]]]));
  });

  it("sends the personalised message to the matched user's devices and marks it SENT", async () => {
    recipients.findOneBy.mockResolvedValue(row());
    push.sendToUsers.mockResolvedValue({ sent: 1, failed: 0, removed: 0, errors: [] });
    await processor.process(job());
    expect(push.sendToUsers).toHaveBeenCalledWith(["u1"], {
      title: "Pagamento em falta",
      body: "Olá Ana, faltam 25,00 €.",
      url: "/admin",
      tag: "vh-notification-n1",
    });
    expect(recipients.update).toHaveBeenCalledWith(
      { id: "r1" },
      expect.objectContaining({ status: RS.SENT, error: null, sentAt: expect.any(Date) }),
    );
  });

  it("ignores other channels and rows already sent", async () => {
    recipients.findOneBy.mockResolvedValue(row({ channel: RC.EMAIL }));
    await processor.process(job());
    recipients.findOneBy.mockResolvedValue(row({ status: RS.SENT }));
    await processor.process(job());
    expect(push.sendToUsers).not.toHaveBeenCalled();
    expect(recipients.update).not.toHaveBeenCalled();
  });

  it("fails without retry when nobody has a device any more (all 410 removed)", async () => {
    recipients.findOneBy.mockResolvedValue(row());
    push.sendToUsers.mockResolvedValue({ sent: 0, failed: 0, removed: 2, errors: [] });
    await expect(processor.process(job())).resolves.toBeUndefined();
    expect(recipients.update).toHaveBeenCalledWith({ id: "r1" }, { status: RS.FAILED, error: "Sem dispositivo com notificações ativas." });
  });

  it("retries a temporary failure, and gives up on the last attempt", async () => {
    recipients.findOneBy.mockResolvedValue(row());
    push.sendToUsers.mockResolvedValue({ sent: 0, failed: 1, removed: 0, errors: ["HTTP 503"] });
    await expect(processor.process(job(0))).rejects.toThrow(/HTTP 503/);
    await expect(processor.process(job(3))).resolves.toBeUndefined();
    expect(recipients.update).toHaveBeenLastCalledWith({ id: "r1" }, { status: RS.FAILED, error: "Falha no envio (HTTP 503)." });
  });

  it("fails when push was switched off or the user has no device", async () => {
    recipients.findOneBy.mockResolvedValue(row());
    push.isEnabled.mockReturnValue(false);
    await processor.process(job());
    expect(recipients.update).toHaveBeenCalledWith({ id: "r1" }, expect.objectContaining({ status: RS.FAILED }));
    push.isEnabled.mockReturnValue(true);
    push.usersWithDevicesByEmail.mockResolvedValue(new Map());
    await processor.process(job());
    expect(push.sendToUsers).not.toHaveBeenCalled();
  });

  it("end to end with web-push mocked: a 410 removes the device and the row fails without retry", async () => {
    setVapid(true);
    try {
      let subRows = [{ id: "s1", userId: "u1", endpoint: FCM, p256dh: "k", auth: "a", userAgent: null, createdAt: new Date(), lastUsedAt: null }];
      const subs = {
        find: vi.fn(async () => subRows),
        update: vi.fn(),
        delete: vi.fn(async ({ id }: { id: string }) => {
          subRows = subRows.filter((r) => r.id !== id);
          return { affected: 1 };
        }),
      };
      const ds = { query: vi.fn(async () => [{ email: "ana@example.com", id: "u1" }]) };
      const real = new PushService(subs as never, ds as never, new PushSender(), { client: null } as never);
      real.onModuleInit();
      sendNotification.mockRejectedValue(pushError(410));
      recipients.findOneBy.mockResolvedValue(row());
      await new PushNotificationsProcessor(recipients as never, real).process(job());
      expect(sendNotification).toHaveBeenCalledTimes(1);
      expect(subRows).toHaveLength(0);
      expect(recipients.update).toHaveBeenCalledWith({ id: "r1" }, expect.objectContaining({ status: RS.FAILED }));
    } finally {
      setVapid(false);
    }
  });
});

describe("pnpm vapid:generate", () => {
  it("prints keys that the API accepts and web-push can sign with", async () => {
    // Path in a variable: the API image only has apps/api, so tsc must not resolve scripts/.
    const script = pathToFileURL(resolve(__dirname, "../../../../scripts/vapid-generate.mjs")).href;
    const { generateVapidKeys } = (await import(script)) as {
      generateVapidKeys: () => { publicKey: string; privateKey: string };
    };
    const actual = await vi.importActual<typeof import("web-push")>("web-push");
    const keys = generateVapidKeys();
    expect(
      vapidConfig({ VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: "mailto:a@b.pt" }),
    ).not.toBeNull();
    const headers = actual.getVapidHeaders("https://fcm.googleapis.com", "mailto:a@b.pt", keys.publicKey, keys.privateKey, "aes128gcm");
    expect(headers.Authorization).toMatch(/^vapid t=/);
    expect(generateVapidKeys().privateKey).not.toBe(keys.privateKey);
  });
});
