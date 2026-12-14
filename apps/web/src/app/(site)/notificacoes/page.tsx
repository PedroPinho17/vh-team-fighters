import type { Metadata } from "next";
import Link from "next/link";
import { PublicPushSettings } from "@/components/public-push/public-push-settings";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";
import { PUBLIC_PUSH_TOPICS, type PublicPushTopic } from "@/lib/public-push";
import { getPublicPushStatus } from "@/lib/public-push-server";

type PageProps = {
  searchParams?: Promise<{ tema?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).publicPush;
  return { title: copy.title, description: copy.metaDescription, robots: { index: false } };
}

function topicParam(value: string | undefined): PublicPushTopic | null {
  return PUBLIC_PUSH_TOPICS.find((topic) => topic === value) ?? null;
}

/** Visitor notifications: pick the topics (events, news, association nights) or turn them off. */
export default async function NotificacoesPage({ searchParams }: PageProps) {
  const [status, locale, params] = await Promise.all([
    getPublicPushStatus(),
    getRequestLocale(),
    searchParams ?? Promise.resolve({} as { tema?: string }),
  ]);
  const messages = t(locale);
  const copy = messages.publicPush;

  return (
    <div className="mx-auto max-w-2xl px-5 py-16">
      <p className="mb-6 text-sm text-muted">
        <Link href="/" className="underline hover:text-accent-bright">
          {messages.common.backHome}
        </Link>
      </p>
      <h1 className="font-display text-4xl text-cream md:text-5xl">{copy.title}</h1>
      <p className="mt-3 text-sm text-cream/75">{copy.intro}</p>
      <div className="mt-10">
        {status.enabled ? (
          <PublicPushSettings
            status={status}
            locale={locale}
            initialTopic={topicParam(params.tema)}
          />
        ) : (
          <p className="border-l-2 border-accent pl-3 text-sm text-cream/80" data-testid="public-push-off">
            {copy.unavailable}
          </p>
        )}
      </div>
    </div>
  );
}
