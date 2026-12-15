/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSOCIATION_DISMISS_COOKIE,
  associationAnnouncementDismissKey,
} from "@/lib/association-public";
import {
  ANNOUNCEMENT_OFFSET_VAR,
  AssociationAnnouncementBar,
  type AssociationAnnouncementBarCopy,
} from "./association-announcement-bar";

const store = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, String(value));
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
  clear: () => store.clear(),
};

vi.stubGlobal("localStorage", localStorageMock);
Object.defineProperty(window, "localStorage", { value: localStorageMock, configurable: true });

const copy: AssociationAnnouncementBarCopy = {
  badgeToday: "Hoje",
  badgeTomorrow: "Amanhã",
  badgeSoon: "Faltam {n} dias",
  reservePlace: "Reservar lugar",
  dismissAnnouncement: "Fechar aviso",
};

const base = {
  locale: "pt" as const,
  postId: "evt-1",
  title: "Noite da Francesinha",
  daysLeft: 3,
  imageUrl: "https://cdn.example/poster.jpg",
  dateSegment: "sexta, 27 nov · a partir das 20h",
  copy,
};

/** Decoded value of the dismissal cookie, or null when unset. */
function dismissCookie(): string | null {
  const pair = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${ASSOCIATION_DISMISS_COOKIE}=`));
  return pair ? decodeURIComponent(pair.slice(ASSOCIATION_DISMISS_COOKIE.length + 1)) : null;
}

function clearDismissCookie() {
  document.cookie = `${ASSOCIATION_DISMISS_COOKIE}=; Path=/; Max-Age=0`;
}

afterEach(() => {
  cleanup();
  store.clear();
  clearDismissCookie();
});

beforeEach(() => {
  store.clear();
  clearDismissCookie();
});

describe("AssociationAnnouncementBar", () => {
  it("shows the day count, and never NaN: without a valid count the badge is hidden", () => {
    const { rerender } = render(
      <AssociationAnnouncementBar {...base} state="soon" daysLeft={4} reserveHref="/associacao" />,
    );
    expect(screen.getByTestId("association-announcement-badge").textContent).toBe("Faltam 4 dias");

    rerender(
      <AssociationAnnouncementBar {...base} state="soon" daysLeft={Number.NaN} reserveHref="/associacao" />,
    );
    expect(screen.queryByTestId("association-announcement-badge")).toBeNull();
    expect(document.body.textContent).not.toMatch(/nan/i);
    expect(screen.getByTestId("association-announcement-cta")).toBeTruthy();
  });

  it("uses Hoje and Amanhã for the last two days", () => {
    const { rerender } = render(
      <AssociationAnnouncementBar {...base} state="tomorrow" daysLeft={1} reserveHref="/associacao" />,
    );
    expect(screen.getByTestId("association-announcement-badge").textContent).toBe("Amanhã");
    rerender(
      <AssociationAnnouncementBar {...base} state="today" daysLeft={0} reserveHref="/associacao" />,
    );
    expect(screen.getByTestId("association-announcement-badge").textContent).toBe("Hoje");
  });

  it("renders soon state with dark badge and outlined CTA", () => {
    render(
      <AssociationAnnouncementBar
        {...base}
        state="soon"
        reserveHref="https://wa.me/351917673853?text=ola"
      />,
    );
    expect(screen.getByTestId("association-announcement-bar").getAttribute("data-state")).toBe(
      "soon",
    );
    expect(screen.getByTestId("association-announcement-badge").textContent).toContain(
      "Faltam 3 dias",
    );
    expect(screen.queryByTestId("association-announcement-pulse")).toBeNull();
    const cta = screen.getByTestId("association-announcement-cta");
    expect(cta.getAttribute("href")).toContain("wa.me/");
    expect(cta.className).toContain("border-white");
  });

  it("renders today state with pulse, white badge and solid CTA", () => {
    render(
      <AssociationAnnouncementBar
        {...base}
        state="today"
        daysLeft={0}
        reserveHref="/associacao#eventos"
      />,
    );
    expect(screen.getByTestId("association-announcement-pulse")).toBeTruthy();
    expect(screen.getByTestId("association-announcement-badge").textContent).toContain("Hoje");
    expect(screen.getByTestId("association-announcement-cta").className).toContain("bg-white");
    expect(screen.getByTestId("association-announcement-cta").getAttribute("href")).toBe(
      "/associacao#eventos",
    );
  });

  it("stays closed for the event when its state advances, and shows the next event", () => {
    const { rerender } = render(
      <AssociationAnnouncementBar
        {...base}
        state="soon"
        reserveHref="/associacao#eventos"
      />,
    );
    fireEvent.click(screen.getByTestId("association-announcement-dismiss"));
    expect(dismissCookie()).toBe(associationAnnouncementDismissKey("evt-1"));
    expect(screen.queryByTestId("association-announcement-bar")).toBeNull();

    rerender(
      <AssociationAnnouncementBar
        {...base}
        state="tomorrow"
        daysLeft={1}
        reserveHref="/associacao#eventos"
      />,
    );
    expect(screen.queryByTestId("association-announcement-bar")).toBeNull();

    rerender(
      <AssociationAnnouncementBar
        {...base}
        postId="evt-2"
        state="tomorrow"
        daysLeft={1}
        reserveHref="/associacao#eventos"
      />,
    );
    expect(screen.getByTestId("association-announcement-bar")).toBeTruthy();
    expect(screen.getByTestId("association-announcement-badge").textContent).toContain("Amanhã");
  });

  it("uses WhatsApp when configured and falls back to /associacao#eventos", () => {
    const { rerender } = render(
      <AssociationAnnouncementBar
        {...base}
        state="tomorrow"
        daysLeft={1}
        reserveHref="https://wa.me/351917673853?text=x"
      />,
    );
    expect(screen.getByTestId("association-announcement-cta").getAttribute("href")).toContain(
      "wa.me",
    );

    rerender(
      <AssociationAnnouncementBar
        {...base}
        state="tomorrow"
        daysLeft={1}
        reserveHref="/associacao#eventos"
      />,
    );
    expect(screen.getByTestId("association-announcement-cta").getAttribute("href")).toBe(
      "/associacao#eventos",
    );
  });

  it("exposes an accessible dismiss control", () => {
    render(
      <AssociationAnnouncementBar
        {...base}
        state="soon"
        reserveHref="/associacao#eventos"
      />,
    );
    expect(screen.getByTestId("association-announcement-dismiss").getAttribute("aria-label")).toBe(
      "Fechar aviso",
    );
  });
});

describe("AssociationAnnouncementBar header offset", () => {
  const offset = () => document.documentElement.style.getPropertyValue(ANNOUNCEMENT_OFFSET_VAR);

  beforeEach(() => {
    document.documentElement.style.removeProperty(ANNOUNCEMENT_OFFSET_VAR);
    // The bar measures itself on the next frame; run frames at once so the offset is synchronous.
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("pushes the fixed header below the visible bar and clears it on dismiss", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      bottom: 56,
    } as DOMRect);
    render(<AssociationAnnouncementBar {...base} state="soon" reserveHref="/associacao#eventos" />);
    expect(offset()).toBe("56px");

    fireEvent.click(screen.getByTestId("association-announcement-dismiss"));
    expect(offset()).toBe("0px");
  });

  it("never sets a negative offset once the bar has scrolled away", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      bottom: -120,
    } as DOMRect);
    render(<AssociationAnnouncementBar {...base} state="soon" reserveHref="/associacao#eventos" />);
    expect(offset()).toBe("0px");
  });

  it("leaves the header at the top once a legacy dismissal hides the bar", () => {
    window.localStorage.setItem(
      "vh.associationAnnouncement.dismissed",
      `${base.postId}:soon`,
    );
    render(<AssociationAnnouncementBar {...base} state="soon" reserveHref="/associacao#eventos" />);
    expect(screen.queryByTestId("association-announcement-bar")).toBeNull();
    expect(offset()).toBe("0px");
  });
});

describe("AssociationAnnouncementBar dismissal cookie", () => {
  it("is in the server markup, so it is part of the first paint (no layout shift)", () => {
    const html = renderToStaticMarkup(
      <AssociationAnnouncementBar {...base} state="soon" reserveHref="/associacao#eventos" />,
    );
    expect(html).toContain('data-testid="association-announcement-bar"');
    expect(html).toContain("data-announcement-bar");
  });

  it("carries a legacy localStorage dismissal over to the cookie", () => {
    window.localStorage.setItem(
      "vh.associationAnnouncement.dismissed",
      `${base.postId}:soon`,
    );
    render(<AssociationAnnouncementBar {...base} state="soon" reserveHref="/associacao#eventos" />);
    expect(screen.queryByTestId("association-announcement-bar")).toBeNull();
    expect(dismissCookie()).toBe("evt-1");
    expect(window.localStorage.getItem("vh.associationAnnouncement.dismissed")).toBeNull();
  });

  it("ignores a legacy dismissal of another event", () => {
    window.localStorage.setItem(
      "vh.associationAnnouncement.dismissed",
      `${base.postId}:soon`,
    );
    render(
      <AssociationAnnouncementBar {...base} postId="evt-9" state="tomorrow" daysLeft={1} reserveHref="/associacao" />,
    );
    expect(screen.getByTestId("association-announcement-bar")).toBeTruthy();
    expect(dismissCookie()).toBeNull();
  });
});
