/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "@/lib/i18n";
import { urlBase64ToUint8Array } from "@/lib/push-browser";
import {
  anyTopic,
  disablePublicPush,
  NO_TOPICS,
  offeredTopics,
  PUBLIC_PUSH_ON_KEY,
  readPublicPushPreferences,
  type PublicPushStatus,
  type PublicPushTopics,
} from "@/lib/public-push";
import { PublicPushBell, topicForPath } from "./public-push-bell";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
import { PublicPushSettings } from "./public-push-settings";

const PUBLIC_KEY = "BCRMBM4DPhpNEZgNee6YMScjB_W-uPWRJ-rsRw_YntSf5K7OR172tJV8YB5s80ClceFXk2mmTA03ejDiiAMe1aY";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/visitor-1";
const copy = t("pt").publicPush;
const ALL: PublicPushTopics = { events: true, news: true, association: true };
const ON: PublicPushStatus = { enabled: true, publicKey: PUBLIC_KEY, topics: ALL };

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
let serverTopics: PublicPushTopics | null;
const pushManager = {
  getSubscription: vi.fn(async () => current),
  subscribe: vi.fn(async () => {
    current = fakeSub();
    return current;
  }),
};
const requestPermission = vi.fn(async () => "granted");
const fetchMock = vi.fn();

function setBrowser(
  opts: { permission?: NotificationPermission; registration?: boolean; ua?: string; ready?: boolean; pushManager?: boolean } = {},
) {
  Object.defineProperty(window, "Notification", {
    configurable: true,
    value: Object.assign(function Notification() {}, { permission: opts.permission ?? "default", requestPermission }),
  });
  if (opts.pushManager === false) {
    Reflect.deleteProperty(window, "PushManager");
  } else {
    Object.defineProperty(window, "PushManager", { configurable: true, value: function PushManager() {} });
  }
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: vi.fn(async () => (opts.registration === false ? undefined : { pushManager })),
      // The app registers /sw.js after load: `ready` settles then (or never, in local dev).
      ready: opts.ready ? Promise.resolve({ pushManager }) : new Promise(() => {}),
    },
  });
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: opts.ua ?? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36",
  });
  window.matchMedia = vi.fn(() => ({ matches: false }) as unknown as MediaQueryList);
}

const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body }) as Response;

function routes(opts: { subscribeStatus?: number } = {}) {
  fetchMock.mockImplementation(async (path: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}"));
    if (path === "/api/public/push/preferences") {
      return json(200, serverTopics ? { subscribed: true, topics: serverTopics, locale: "pt" } : { subscribed: false });
    }
    if (path === "/api/public/push/subscribe") {
      if (opts.subscribeStatus) return json(opts.subscribeStatus, {});
      serverTopics = anyTopic(body.topics) ? body.topics : null;
      return json(200, serverTopics ? { subscribed: true, topics: serverTopics, locale: body.locale } : { subscribed: false });
    }
    if (path === "/api/public/push/unsubscribe") {
      serverTopics = null;
      return json(200, { removed: 1 });
    }
    throw new Error(`unexpected ${path}`);
  });
}

function subscribeBodies() {
  return fetchMock.mock.calls
    .filter(([p]) => p === "/api/public/push/subscribe")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  pathname = "/";
  current = null;
  serverTopics = null;
  setBrowser();
  routes();
  vi.stubGlobal("fetch", fetchMock);
});

describe("public push helpers", () => {
  it("keeps only the topics on offer", () => {
    expect(offeredTopics(ALL, { events: true, news: false, association: true })).toEqual({
      events: true,
      news: false,
      association: true,
    });
    expect(anyTopic(NO_TOPICS)).toBe(false);
    expect(anyTopic({ ...NO_TOPICS, news: true })).toBe(true);
  });

  it("asks nothing (no request, no permission) for a browser without a subscription", async () => {
    await expect(readPublicPushPreferences()).resolves.toEqual({ subscribed: false });
    await disablePublicPush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("turning off only tells the server: the browser subscription stays for the backoffice", async () => {
    current = fakeSub();
    await disablePublicPush();
    expect(fetchMock).toHaveBeenCalledWith("/api/public/push/unsubscribe", expect.objectContaining({ method: "POST" }));
    expect(current.unsubscribe).not.toHaveBeenCalled();
  });
});

describe("PublicPushBell (header)", () => {
  const bell = () => screen.getByTestId("public-push-bell");

  it("is not shown when notifications are off", () => {
    const { container } = render(
      <PublicPushBell status={{ enabled: false, publicKey: null, topics: NO_TOPICS }} locale="pt" />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("asks nothing on page load; opening it shows the settings with this page's topic ticked", async () => {
    pathname = "/eventos";
    render(<PublicPushBell status={ON} locale="pt" />);
    expect(bell().getAttribute("aria-label")).toBe(copy.bellLabel);
    expect(bell().getAttribute("aria-expanded")).toBe("false");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigator.serviceWorker.getRegistration).not.toHaveBeenCalled();

    fireEvent.click(bell());
    expect(screen.getByRole("dialog", { name: copy.title })).toBeTruthy();
    expect(bell().getAttribute("aria-expanded")).toBe("true");
    expect((screen.getByTestId("public-push-topic-events") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId("public-push-topic-news") as HTMLInputElement).checked).toBe(false);
    await waitFor(() => expect(navigator.serviceWorker.getRegistration).toHaveBeenCalled());
    expect(requestPermission).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(bell());
  });

  it("closes on a click outside", () => {
    render(
      <div>
        <PublicPushBell status={ON} locale="pt" />
        <p data-testid="outside">x</p>
      </div>,
    );
    fireEvent.click(bell());
    fireEvent.pointerDown(screen.getByTestId("outside"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("turning them on asks permission on the click, subscribes and shows the dot", async () => {
    pathname = "/noticias";
    render(<PublicPushBell status={ON} locale="fr" />);
    expect(screen.queryByTestId("public-push-bell-dot")).toBeNull();
    fireEvent.click(bell());
    await waitFor(() => expect(navigator.serviceWorker.getRegistration).toHaveBeenCalled());
    await act(async () => {
      fireEvent.click(screen.getByTestId("public-push-save"));
    });
    await screen.findByTestId("public-push-bell-dot");
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(subscribeBodies()[0]).toEqual({
      subscription: { endpoint: ENDPOINT, keys: { p256dh: "p256", auth: "auth" } },
      topics: { events: false, news: true, association: false },
      locale: "fr",
    });
    expect(bell().getAttribute("aria-label")).toBe(t("fr").publicPush.bellOnLabel);
  });

  it("shows the dot from an earlier visit without asking the API", () => {
    window.localStorage.setItem(PUBLIC_PUSH_ON_KEY, "1");
    render(<PublicPushBell status={ON} locale="pt" />);
    expect(screen.getByTestId("public-push-bell-dot")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("first visit, worker not registered yet: saving waits for it", async () => {
    setBrowser({ registration: false, ready: true });
    pathname = "/associacao";
    render(<PublicPushBell status={ON} locale="pt" />);
    fireEvent.click(bell());
    await waitFor(() => expect(navigator.serviceWorker.getRegistration).toHaveBeenCalled());
    expect(screen.queryByTestId("public-push-blocked")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByTestId("public-push-save"));
    });
    expect((await screen.findByTestId("public-push-notice")).textContent).toBe(copy.saved);
    expect(subscribeBodies()[0].topics).toEqual({ events: false, news: false, association: true });
  });

  it("without any worker (local dev) saving explains it after a short wait", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setBrowser({ registration: false });
      render(<PublicPushBell status={ON} locale="pt" />);
      fireEvent.click(bell());
      await act(async () => {
        fireEvent.click(screen.getByTestId("public-push-save"));
        await vi.advanceTimersByTimeAsync(4100);
      });
      expect((await screen.findByTestId("public-push-notice")).textContent).toBe(copy.unsupported);
      expect(requestPermission).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("iPhone Safari outside the home-screen app: the panel says to add it first", async () => {
    setBrowser({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1" });
    render(<PublicPushBell status={ON} locale="pt" />);
    fireEvent.click(bell());
    expect((await screen.findByTestId("public-push-blocked")).textContent).toBe(copy.iosInstall);
    expect((screen.getByTestId("public-push-save") as HTMLButtonElement).disabled).toBe(true);
  });

  it("picks the topic of the page it is opened on", () => {
    expect(topicForPath("/eventos")).toBe("events");
    expect(topicForPath("/eventos/abc")).toBe("events");
    expect(topicForPath("/noticias/um-titulo")).toBe("news");
    expect(topicForPath("/associacao")).toBe("association");
    expect(topicForPath("/")).toBeNull();
    expect(topicForPath(null)).toBeNull();
  });
});

describe("PublicPushSettings", () => {
  it("ticks the topic from ?tema= for a new subscriber and saves only what is ticked", async () => {
    render(<PublicPushSettings status={ON} locale="pt" initialTopic="news" />);
    const news = screen.getByTestId("public-push-topic-news") as HTMLInputElement;
    expect(news.checked).toBe(true);
    expect((screen.getByTestId("public-push-topic-events") as HTMLInputElement).checked).toBe(false);
    await waitFor(() => expect(navigator.serviceWorker.getRegistration).toHaveBeenCalled());

    await act(async () => {
      fireEvent.click(screen.getByTestId("public-push-save"));
    });
    expect((await screen.findByTestId("public-push-notice")).textContent).toBe(copy.saved);
    expect(subscribeBodies()[0].topics).toEqual({ events: false, news: true, association: false });
    expect(screen.getByTestId("public-push-state").textContent).toBe(copy.statusOn);
  });

  it("shows only the topics on offer and asks for one before saving", async () => {
    render(<PublicPushSettings status={{ ...ON, topics: { events: true, news: false, association: true } }} locale="pt" />);
    expect(screen.queryByTestId("public-push-topic-news")).toBeNull();
    await waitFor(() => expect(navigator.serviceWorker.getRegistration).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId("public-push-topic-events"));
    fireEvent.click(screen.getByTestId("public-push-topic-association"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("public-push-save"));
    });
    expect((await screen.findByRole("alert")).textContent).toBe(copy.pickOne);
    expect(subscribeBodies()).toEqual([]);
  });

  it("loads the saved topics and turns everything off on the server", async () => {
    current = fakeSub();
    serverTopics = { events: true, news: false, association: true };
    render(<PublicPushSettings status={ON} locale="pt" />);
    await waitFor(() =>
      expect((screen.getByTestId("public-push-topic-news") as HTMLInputElement).checked).toBe(false),
    );
    expect((screen.getByTestId("public-push-topic-events") as HTMLInputElement).checked).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByTestId("public-push-disable"));
    });
    expect((await screen.findByTestId("public-push-notice")).textContent).toBe(copy.disabled);
    expect(fetchMock).toHaveBeenCalledWith("/api/public/push/unsubscribe", expect.anything());
    expect(current?.unsubscribe).not.toHaveBeenCalled();
  });

  it("says when the server has no keys (503)", async () => {
    routes({ subscribeStatus: 503 });
    render(<PublicPushSettings status={ON} locale="pt" />);
    await waitFor(() => expect(navigator.serviceWorker.getRegistration).toHaveBeenCalled());
    await act(async () => {
      fireEvent.click(screen.getByTestId("public-push-save"));
    });
    expect((await screen.findByTestId("public-push-notice")).textContent).toBe(copy.unavailable);
  });
});
