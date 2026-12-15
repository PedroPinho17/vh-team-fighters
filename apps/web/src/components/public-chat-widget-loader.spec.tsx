/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dynamicCalls = vi.hoisted(() => ({ options: [] as unknown[] }));
vi.mock("next/dynamic", () => ({
  default: (_loader: unknown, options: unknown) => {
    dynamicCalls.options.push(options);
    return function LazyChat() {
      return <div data-testid="lazy-chat" />;
    };
  },
}));

import { PublicChatWidgetLoader } from "./public-chat-widget-loader";
import { publicChatCopy } from "@/lib/public-ui-labels";
import { t } from "@/lib/i18n";

const copy = publicChatCopy(t("pt"));

describe("PublicChatWidgetLoader", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is a client-only chunk (never in the server HTML)", () => {
    expect(dynamicCalls.options).toContainEqual({ ssr: false });
  });

  it("renders nothing on the first paint and loads the chat once the page is idle", () => {
    render(<PublicChatWidgetLoader enabled locale="pt" copy={copy} />);
    expect(screen.queryByTestId("lazy-chat")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1_200);
    });
    expect(screen.getByTestId("lazy-chat")).toBeTruthy();
  });

  it("uses requestIdleCallback when the browser has it", () => {
    let fire: (() => void) | undefined;
    vi.stubGlobal("requestIdleCallback", (cb: () => void) => {
      fire = cb;
      return 1;
    });
    vi.stubGlobal("cancelIdleCallback", () => undefined);
    render(<PublicChatWidgetLoader enabled locale="pt" copy={copy} />);
    expect(screen.queryByTestId("lazy-chat")).toBeNull();
    act(() => fire?.());
    expect(screen.getByTestId("lazy-chat")).toBeTruthy();
  });

  it("never loads the chat when the module is off", () => {
    render(<PublicChatWidgetLoader enabled={false} locale="pt" copy={copy} />);
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.queryByTestId("lazy-chat")).toBeNull();
  });
});
