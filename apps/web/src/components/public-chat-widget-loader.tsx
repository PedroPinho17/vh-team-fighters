"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentProps } from "react";
import type { PublicChatWidget as PublicChatWidgetType } from "./public-chat-widget";

/** The widget's code is a separate chunk, requested only once the page is idle. */
const PublicChatWidget = dynamic(
  () => import("./public-chat-widget").then((m) => m.PublicChatWidget),
  { ssr: false },
);

/** Longest wait for an idle moment before the chat button is loaded anyway. */
export const CHAT_IDLE_TIMEOUT_MS = 3_000;

/**
 * Resolves `true` once the browser is idle after hydration (requestIdleCallback, or a short
 * timer where it does not exist), so the chat never competes with the hero for the network
 * or the main thread.
 */
export function useAfterIdle(timeoutMs = CHAT_IDLE_TIMEOUT_MS): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const done = () => setReady(true);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(done, { timeout: timeoutMs });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(done, Math.min(timeoutMs, 1_200));
    return () => window.clearTimeout(id);
  }, [timeoutMs]);
  return ready;
}

/**
 * Floating public chat, loaded lazily: nothing of it is in the server HTML or in the first
 * JavaScript the page runs. The button is position: fixed, so it appearing later moves
 * nothing on the page (no layout shift).
 */
export function PublicChatWidgetLoader(props: ComponentProps<typeof PublicChatWidgetType>) {
  const ready = useAfterIdle();
  if (!props.enabled || !ready) return null;
  return <PublicChatWidget {...props} />;
}
