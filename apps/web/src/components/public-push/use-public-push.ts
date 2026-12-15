"use client";

import { useCallback, useEffect, useState } from "react";
import { localize } from "@/lib/i18n/pack";
import { PUSH_COPY } from "@/lib/i18n/push";
import type { PublicLocale } from "@/lib/locale";
import { browserPushSupport, PushPermissionError, type PushSupport } from "@/lib/push-browser";
import {
  disablePublicPush,
  NO_TOPICS,
  PublicPushApiError,
  readPublicPushPreferences,
  rememberPublicPushOn,
  savePublicPushPreferences,
  type PublicPushStatus,
  type PublicPushTopics,
} from "@/lib/public-push";

export type PublicPushNotice = { kind: "ok" | "error"; text: string } | null;

export type PublicPushState = {
  /** null until read on the client (server render and first paint). */
  support: PushSupport | null;
  /** Topics the server has for this browser (all false when it does not know it). */
  saved: PublicPushTopics;
  subscribed: boolean;
  busy: boolean;
  notice: PublicPushNotice;
  save: (topics: PublicPushTopics) => Promise<boolean>;
  disable: () => Promise<void>;
};

/** Message, in the visitor's language, for a browser state that blocks subscribing. */
export function supportMessage(support: PushSupport | null, locale: PublicLocale): string | null {
  const copy = localize(PUSH_COPY.publicPush, locale);
  if (support === "unsupported" || support === "no-worker") return copy.unsupported;
  if (support === "ios-install") return copy.iosInstall;
  if (support === "denied") return copy.denied;
  return null;
}

function errorMessage(error: unknown, locale: PublicLocale): string {
  const copy = localize(PUSH_COPY.publicPush, locale);
  if (error instanceof PushPermissionError) {
    if (error.reason === "denied") return copy.denied;
    if (error.reason === "no-worker") return copy.unsupported;
    return copy.noPermission;
  }
  if (error instanceof PublicPushApiError) {
    if (error.status === 503) return copy.unavailable;
    if (error.status === 400) return copy.unsupported;
  }
  return copy.failed;
}

/**
 * Visitor's notifications on this browser. Reads support and saved topics on mount (never
 * prompts); permission is only asked inside save(), which runs from a click.
 */
export function usePublicPush(status: PublicPushStatus, locale: PublicLocale): PublicPushState {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [saved, setSaved] = useState<PublicPushTopics>(NO_TOPICS);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<PublicPushNotice>(null);
  const copy = localize(PUSH_COPY.publicPush, locale);

  useEffect(() => {
    if (!status.enabled) return;
    let cancelled = false;
    void (async () => {
      const s = await browserPushSupport().catch(() => "unsupported" as const);
      if (cancelled) return;
      setSupport(s);
      if (s !== "ready") return;
      const prefs = await readPublicPushPreferences().catch(() => null);
      if (cancelled || !prefs) return;
      rememberPublicPushOn(prefs.subscribed);
      setSubscribed(prefs.subscribed);
      setSaved(prefs.subscribed ? prefs.topics : NO_TOPICS);
    })();
    return () => {
      cancelled = true;
    };
  }, [status.enabled]);

  const save = useCallback(
    async (topics: PublicPushTopics) => {
      if (!status.publicKey) return false;
      setBusy(true);
      setNotice(null);
      try {
        const prefs = await savePublicPushPreferences(status.publicKey, topics, locale);
        rememberPublicPushOn(prefs.subscribed);
        setSubscribed(prefs.subscribed);
        setSaved(prefs.subscribed ? prefs.topics : NO_TOPICS);
        setNotice({ kind: "ok", text: prefs.subscribed ? copy.saved : copy.disabled });
        return true;
      } catch (error) {
        if (error instanceof PushPermissionError && error.reason === "denied") setSupport("denied");
        setNotice({ kind: "error", text: errorMessage(error, locale) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [status.publicKey, locale, copy.saved, copy.disabled],
  );

  const disable = useCallback(async () => {
    setBusy(true);
    setNotice(null);
    try {
      await disablePublicPush();
      rememberPublicPushOn(false);
      setSubscribed(false);
      setSaved(NO_TOPICS);
      setNotice({ kind: "ok", text: copy.disabled });
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error, locale) });
    } finally {
      setBusy(false);
    }
  }, [locale, copy.disabled]);

  return { support, saved, subscribed, busy, notice, save, disable };
}
