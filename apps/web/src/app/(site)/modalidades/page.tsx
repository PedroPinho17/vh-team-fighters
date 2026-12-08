import Link from "next/link";
import type { Metadata } from "next";
import { getSiteContent } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).modalities;
  return { title: copy.title, description: copy.metaDescription };
}

export default async function ModalidadesPage() {
  const locale = await getRequestLocale();
  const copy = t(locale).modalities;
  const content = await getSiteContent();
  const modalities = content.modalities.filter((m) => m.published !== false);

  return (
    <div className="bg-ink text-cream">
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 md:pt-14">
        <h1 className="font-display text-6xl tracking-wide">{copy.title}</h1>
        <p className="mt-3 max-w-2xl text-cream/85">{copy.intro}</p>

        {modalities.length === 0 ? (
          <p className="mt-12 border border-line bg-panel p-6 text-muted">{copy.empty}</p>
        ) : (
          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {modalities.map((m) => {
              const image = mediaUrl(m.imageUrl);
              return (
                <li
                  key={m.id}
                  id={m.slug || undefined}
                  className="flex scroll-mt-24 flex-col border border-line bg-panel"
                >
                  <div className="aspect-[16/10] bg-ink">
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs uppercase tracking-widest text-muted">
                        {m.name}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h2 className="font-display text-3xl tracking-wide">{m.name}</h2>
                    {m.shortDescription && (
                      <p className="mt-2 text-sm text-cream/80">{m.shortDescription}</p>
                    )}
                    <Link
                      href={`/horarios#${encodeURIComponent(m.slug || m.name)}`}
                      className="mt-auto inline-flex min-h-11 items-center self-start pt-2 text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream"
                    >
                      {copy.scheduleLink}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
