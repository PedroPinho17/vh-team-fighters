/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { adminFetch, toastSuccess } = vi.hoisted(() => ({ adminFetch: vi.fn(), toastSuccess: vi.fn() }));
vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));
vi.mock("@/lib/admin-dialog", () => ({ toastSuccess: (...a: unknown[]) => toastSuccess(...a) }));

import { DeviceNotifications } from "./device-notifications";
import { detectPushSupport, PUSH_SUPPORT_MESSAGE, urlBase64ToUint8Array } from "@/lib/push";

const PUBLIC_KEY = "BCRMBM4DPhpNEZgNee6YMScjB_W-uPWRJ-rsRw_YntSf5K7OR172tJV8YB5s80ClceFXk2mmTA03ejDiiAMe1aY";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/device-1";

type FakeSub = { endpoint: string; options: { applicationServerKey: ArrayBuffer | null }; toJSON: () => unknown; unsubscribe: ReturnType<typeof vi.fn> };

function fakeSub(): FakeSub {
  return {
    endpoint: ENDPOINT,
    options: { applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY).buffer },
    toJSON: () => ({ endpoint: ENDPOINT, expirationTime: null, keys: { p256dh: "p256", auth: "auth" } }),
    unsubscribe: vi.fn(async () => true),
  };
}

let current: FakeSub | null;
const pushManager = {
  getSubscription: vi.fn(async () => current),
  subscribe: vi.fn(async () => {
    current = fakeSub();
    return current;
  }),
};
const requestPermission = vi.fn(async () => "granted");

function setBrowser(opts: { permission?: NotificationPermission; registration?: boolean; ua?: string } = {}) {
  Object.defineProperty(window, "Notification", {
    configurable: true,
    value: Object.assign(function Notification() {}, { permission: opts.permission ?? "default", requestPermission }),
  });
  Object.defineProperty(window, "PushManager", { configurable: true, value: function PushManager() {} });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: vi.fn(async () => (opts.registration === false ? undefined : { pushManager })) },
  });
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: opts.ua ?? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36",
  });
  window.matchMedia = vi.fn(() => ({ matches: false }) as unknown as MediaQueryList);
}

let devices: Array<{ id: string; label: string; endpoint: string; createdAt: string; lastUsedAt: null }>;

function routes(enabled = true) {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/api/admin/me/push") return { enabled, publicKey: enabled ? PUBLIC_KEY : null, devices };
    if (path === "/api/admin/me/push/subscribe") {
      const body = JSON.parse(String(init?.body));
      devices = [{ id: "d1", label: "Chrome · Windows", endpoint: body.endpoint, createdAt: "2026-12-09T10:00:00Z", lastUsedAt: null }];
      return { enabled, publicKey: PUBLIC_KEY, devices };
    }
    if (path === "/api/admin/me/push/unsubscribe") {
      devices = [];
      return { removed: 1 };
    }
    if (path === "/api/admin/me/push/test") return { sent: 1, failed: 0, removed: 0, errors: [] };
    throw new Error(`unexpected ${path}`);
  });
}

const toggle = () => screen.getByRole("switch", { name: "Notificações no dispositivo" });

afterEach(() => cleanup());
beforeEach(() => {
  vi.clearAllMocks();
  current = null;
  devices = [];
  setBrowser();
  routes();
});

describe("push helpers", () => {
  it("decodes the VAPID public key (65-byte uncompressed point)", () => {
    const bytes = urlBase64ToUint8Array(PUBLIC_KEY);
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(4);
  });

  it("detects what the browser can do", () => {
    const base = {
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotification: true,
      permission: "default" as NotificationPermission,
      isIos: false,
      standalone: false,
      hasRegistration: true,
    };
    expect(detectPushSupport(base)).toBe("ready");
    expect(detectPushSupport({ ...base, isIos: true })).toBe("ios-install");
    expect(detectPushSupport({ ...base, isIos: true, standalone: true })).toBe("ready");
    expect(detectPushSupport({ ...base, hasPushManager: false })).toBe("unsupported");
    expect(detectPushSupport({ ...base, permission: "denied" })).toBe("denied");
    expect(detectPushSupport({ ...base, hasRegistration: false })).toBe("no-worker");
  });
});

describe("DeviceNotifications", () => {
  it("is hidden when the server has no VAPID keys", async () => {
    routes(false);
    const { container } = render(<DeviceNotifications />);
    await waitFor(() => expect(adminFetch).toHaveBeenCalledWith("/api/admin/me/push"));
    expect(container.innerHTML).toBe("");
  });

  it("never asks for permission on load; asks only when switched on, then subscribes", async () => {
    render(<DeviceNotifications />);
    const sw = await screen.findByRole("switch", { name: "Notificações no dispositivo" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(requestPermission).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(sw);
    });
    await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("true"));
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY),
    });
    const call = adminFetch.mock.calls.find(([p]) => p === "/api/admin/me/push/subscribe") as [string, RequestInit];
    // Only endpoint + keys (the API forbids unknown fields).
    expect(JSON.parse(String(call[1].body))).toEqual({ endpoint: ENDPOINT, keys: { p256dh: "p256", auth: "auth" } });
    expect(toastSuccess).toHaveBeenCalledWith("Notificações ativas neste dispositivo.", { link: false });

    // Test push, then switch off.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enviar teste" }));
    });
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Notificação de teste enviada para 1 dispositivo.", { link: false }),
    );
    await act(async () => {
      fireEvent.click(toggle());
    });
    await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("false"));
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/me/push/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint: ENDPOINT }),
    });
  });

  it("explains a refused permission and stays off", async () => {
    requestPermission.mockResolvedValueOnce("denied");
    render(<DeviceNotifications />);
    const sw = await screen.findByRole("switch", { name: "Notificações no dispositivo" });
    await act(async () => {
      fireEvent.click(sw);
    });
    expect((await screen.findByRole("alert")).textContent).toBe(PUSH_SUPPORT_MESSAGE.denied);
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it("a site already blocked: switch disabled with how to unblock", async () => {
    setBrowser({ permission: "denied" });
    render(<DeviceNotifications />);
    const sw = await screen.findByRole("switch", { name: "Notificações no dispositivo" });
    expect((sw as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(PUSH_SUPPORT_MESSAGE.denied)).toBeTruthy();
  });

  it("iPhone Safari outside the home-screen app: tells to add it first", async () => {
    setBrowser({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1" });
    render(<DeviceNotifications />);
    await screen.findByRole("switch", { name: "Notificações no dispositivo" });
    expect(screen.getByText(PUSH_SUPPORT_MESSAGE["ios-install"])).toBeTruthy();
  });

  it("without a service worker (local dev) the switch is off and explained", async () => {
    setBrowser({ registration: false });
    render(<DeviceNotifications />);
    const sw = await screen.findByRole("switch", { name: "Notificações no dispositivo" });
    expect((sw as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(PUSH_SUPPORT_MESSAGE["no-worker"])).toBeTruthy();
  });
});
