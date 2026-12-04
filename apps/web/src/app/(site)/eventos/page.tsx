import { notFound } from "next/navigation";
import { getPublicModules } from "@/lib/modules";
import Link from "next/link";
import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { DATE_LOCALE } from "@/lib/locale";
import { t } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).events;
  return { title: copy.title, description: copy.metaDescription };
}

type Event = {
  id: string;
  title: string;
  date: string;
  location?: string | null;
  description?: string | null;
  imageKey?: string | null;
};

export default async function EventosPage() {
  if (!(await getPublicModules()).events) notFound();
  const locale = await getRequestLocale();
  const copy = t(locale).events;
  const events = await publicGet<Event[]>("/api/public/events").catch(() => [] as Event[]);

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-6xl px-5 pb-20">
        <h1 className="font-display text-6xl tracking-wide text-cream">{copy.title}</h1>
        <div className="mt-12 space-y-4">
          {events.map((e) => {
            const img = mediaUrl(e.imageKey);
            return (
              <Link
                key={e.id}
                href={`/eventos/${e.id}`}
                className="grid gap-0 overflow-hidden border border-line bg-panel transition hover:border-accent md:grid-cols-[200px_1fr]"
              >
                <div
                  className="min-h-36 bg-panel-2 bg-cover bg-center"
                  style={{
                    backgroundImage: img
                      ? `url(${img})`
                      : "none",
                  }}
                  role={img ? "img" : undefined}
                  aria-label={img ? e.title : undefined}
                />
                <div className="p-6">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <h2 className="font-display text-3xl text-cream">{e.title}</h2>
                    <p className="text-sm text-muted">
                      {new Date(e.date).toLocaleDateString(DATE_LOCALE[locale], {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  {e.location && <p className="mt-2 text-sm text-accent-bright">{e.location}</p>}
                  {e.description && <p className="mt-3 text-sm text-cream/70">{e.description}</p>}
                </div>
              </Link>
            );
          })}
          {!events.length && (
            <p className="text-muted">{copy.empty}</p>
          )}
        </div>
      </div>
    </div>
  );
}
