import Link from "next/link";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import type { Modality } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";

type Props = { locale: PublicLocale; modalities: Modality[] };

export function HomeModalitiesSection({ locale, modalities }: Props) {
  const copy = t(locale);
  return (
    <section className="border-t border-line bg-panel text-cream">
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-5xl tracking-wide">{copy.home.modalities}</h2>
          <Link
            href="/modalidades"
            className="inline-flex min-h-11 items-center text-sm uppercase tracking-widest text-accent-bright hover:text-cream"
          >
            {copy.home.modalitiesAll}
          </Link>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {modalities.map((m) => {
            const image = mediaUrl(m.imageUrl);
            return (
              <article key={m.id} className="flex flex-col overflow-hidden border border-line bg-ink">
                <div className="aspect-[16/10] bg-panel-2">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs uppercase tracking-widest text-muted">
                      {m.name}
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-3xl">{m.name}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    {m.shortDescription || m.description}
                  </p>
                  <Link
                    href={`/horarios#${encodeURIComponent(m.slug || m.name)}`}
                    className="mt-auto inline-flex min-h-11 items-center self-start pt-2 text-xs font-semibold uppercase tracking-widest text-accent-bright hover:text-cream"
                  >
                    {copy.modalities.scheduleLink}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
