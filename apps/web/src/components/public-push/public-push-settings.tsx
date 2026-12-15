"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { localize } from "@/lib/i18n/pack";
import { PUSH_COPY } from "@/lib/i18n/push";
import type { PublicLocale } from "@/lib/locale";
import {
  anyTopic,
  offeredTopics,
  PUBLIC_PUSH_TOPICS,
  type PublicPushStatus,
  type PublicPushTopic,
  type PublicPushTopics,
} from "@/lib/public-push";
import { supportMessage, usePublicPush } from "./use-public-push";

type Props = {
  status: PublicPushStatus;
  locale: PublicLocale;
  /** Topic ticked by default for a new subscriber (?tema=…), when it is on offer. */
  initialTopic?: PublicPushTopic | null;
  /** "panel": inside the header bell popover (no card chrome, smaller). */
  variant?: "page" | "panel";
};

/**
 * The visitor's notification settings: one checkbox per topic on offer, save, turn all off.
 * Shown on /notificacoes; the per-page «Avisar-me» buttons link here to manage.
 */
export function PublicPushSettings({ status, locale, initialTopic, variant = "page" }: Props) {
  const panel = variant === "panel";
  const copy = localize(PUSH_COPY.publicPush, locale);
  const push = usePublicPush(status, locale);
  const offered = status.topics;
  const [choice, setChoice] = useState<PublicPushTopics>(() => {
    const start = { events: false, news: false, association: false };
    if (initialTopic && offered[initialTopic]) start[initialTopic] = true;
    else for (const topic of PUBLIC_PUSH_TOPICS) start[topic] = offered[topic];
    return start;
  });
  const [pickOne, setPickOne] = useState(false);

  // Once the saved topics are known, the checkboxes show them.
  useEffect(() => {
    if (push.subscribed) setChoice(push.saved);
  }, [push.subscribed, push.saved]);

  // The worker registers after load (first visit): saving waits for it, so it blocks nothing.
  const blocked = push.support === "no-worker" ? null : supportMessage(push.support, locale);
  const labels: Record<PublicPushTopic, { title: string; help: string }> = {
    events: { title: copy.topicEvents, help: copy.topicEventsHelp },
    news: { title: copy.topicNews, help: copy.topicNewsHelp },
    association: { title: copy.topicAssociation, help: copy.topicAssociationHelp },
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const topics = offeredTopics(choice, offered);
    if (!anyTopic(topics)) {
      setPickOne(true);
      return;
    }
    setPickOne(false);
    await push.save(topics);
  }

  return (
    <form
      onSubmit={onSubmit}
      className={panel ? "" : "rounded-xl border border-line bg-panel p-5 md:p-8"}
      data-testid="public-push-settings"
      noValidate
    >
      <p className="flex items-center gap-2 text-sm text-cream/85" data-testid="public-push-state">
        {push.subscribed ? (
          <>
            <Bell aria-hidden className="h-4 w-4 text-accent-bright" />
            {copy.statusOn}
          </>
        ) : (
          <>
            <BellOff aria-hidden className="h-4 w-4 text-muted" />
            {copy.statusOff}
          </>
        )}
      </p>

      <fieldset className={panel ? "mt-4" : "mt-6"} disabled={push.busy || Boolean(blocked)}>
        <legend className="text-xs font-semibold uppercase tracking-widest text-muted">{copy.topicsLegend}</legend>
        <ul className="mt-3 space-y-3">
          {PUBLIC_PUSH_TOPICS.filter((topic) => offered[topic]).map((topic) => (
            <li key={topic}>
              <label
                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-line transition hover:border-line-strong ${panel ? "p-3" : "p-4"}`}
              >
                <input
                  type="checkbox"
                  name={topic}
                  checked={choice[topic]}
                  onChange={(e) => setChoice((c) => ({ ...c, [topic]: e.target.checked }))}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
                  data-testid={`public-push-topic-${topic}`}
                />
                <span>
                  <span className="block font-semibold text-cream">{labels[topic].title}</span>
                  {panel ? null : <span className="mt-0.5 block text-sm text-muted">{labels[topic].help}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      {blocked ? (
        <p className="mt-5 text-sm text-amber-200" role="status" data-testid="public-push-blocked">
          {blocked}
        </p>
      ) : null}
      {pickOne ? (
        <p className="mt-5 text-sm text-red-200" role="alert">
          {copy.pickOne}
        </p>
      ) : null}
      {push.notice ? (
        <p
          className={`mt-5 text-sm ${push.notice.kind === "ok" ? "text-emerald-300" : "text-red-200"}`}
          role={push.notice.kind === "ok" ? "status" : "alert"}
          data-testid="public-push-notice"
        >
          {push.notice.text}
        </p>
      ) : null}

      <div className={`${panel ? "mt-4" : "mt-6"} flex flex-wrap gap-3`}>
        <Button type="submit" size={panel ? "default" : "lg"} disabled={push.busy || Boolean(blocked)} data-testid="public-push-save">
          {push.busy ? copy.working : push.subscribed ? copy.save : copy.enable}
        </Button>
        {push.subscribed ? (
          <Button
            type="button"
            variant="outline"
            size={panel ? "default" : "lg"}
            disabled={push.busy}
            onClick={() => void push.disable()}
            data-testid="public-push-disable"
          >
            {copy.disable}
          </Button>
        ) : null}
      </div>

      <p className={`${panel ? "mt-4" : "mt-6"} text-xs leading-relaxed text-muted`}>{copy.privacyNote}</p>
    </form>
  );
}
