"use client";

import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { t } from "@/lib/i18n";
import type { PublicLocale } from "@/lib/locale";
import type { PublicPushStatus, PublicPushTopic } from "@/lib/public-push";
import { cn } from "@/lib/utils";
import { supportMessage, usePublicPush } from "./use-public-push";

type Props = {
  status: PublicPushStatus;
  locale: PublicLocale;
  topic: PublicPushTopic;
  className?: string;
};

/**
 * «Avisar-me de novos eventos» on a content page: one click adds this topic to whatever the
 * visitor already follows. Nothing when notifications are off or the topic is not on offer;
 * once followed, it says so and links to /notificacoes to manage.
 */
export function PublicPushPrompt({ status, locale, topic, className }: Props) {
  const copy = t(locale).publicPush;
  const push = usePublicPush(status, locale);
  if (!status.enabled || !status.topics[topic]) return null;
  // Browsers that cannot do it at all get nothing; the others get the button or the reason.
  if (push.support === "unsupported" || push.support === "no-worker") return null;

  const label = { events: copy.promptEvents, news: copy.promptNews, association: copy.promptAssociation }[topic];
  const following = push.subscribed && push.saved[topic];
  const blocked = supportMessage(push.support, locale);
  const manageHref = `/notificacoes?tema=${topic}`;

  return (
    <div
      className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 text-sm", className)}
      data-testid={`public-push-prompt-${topic}`}
    >
      {following ? (
        <p className="inline-flex min-h-11 items-center gap-2 text-cream/85">
          <BellRing aria-hidden className="h-4 w-4 text-accent-bright" />
          {copy.promptOn}
        </p>
      ) : (
        <button
          type="button"
          disabled={push.busy || Boolean(blocked)}
          onClick={() => void push.save({ ...push.saved, [topic]: true })}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line-strong px-4 font-semibold text-cream transition hover:border-accent hover:text-accent-bright disabled:opacity-60"
          data-testid={`public-push-prompt-${topic}-button`}
        >
          <Bell aria-hidden className="h-4 w-4" />
          {push.busy ? copy.working : label}
        </button>
      )}
      <Link href={manageHref} className="inline-flex min-h-11 items-center text-accent-bright hover:text-cream">
        {copy.manage}
      </Link>
      {blocked ? (
        <p className="w-full text-amber-200" role="status">
          {blocked}
        </p>
      ) : null}
      {push.notice && !following ? (
        <p className={cn("w-full", push.notice.kind === "ok" ? "text-emerald-300" : "text-red-200")} role="status">
          {push.notice.text}
        </p>
      ) : null}
    </div>
  );
}
