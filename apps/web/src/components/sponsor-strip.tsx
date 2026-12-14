import { MediaImage } from "@/components/ui/media-image";
import Link from "next/link";
import { mediaUrl } from "@/lib/utils";
import type { PublicSponsor } from "@/lib/site-content";

type Props = {
  sponsors: PublicSponsor[];
  title: string;
  seeAll: string;
  tone?: "dark" | "light";
};

export function SponsorStrip({
  sponsors,
  title,
  seeAll,
  tone = "dark",
}: Props) {
  if (!sponsors.length) return null;
  const dark = tone === "dark";

  return (
    <section className={dark ? "border-t border-line bg-ink" : "bg-panel text-cream"}>
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2
            className={`font-display text-3xl tracking-wide ${dark ? "text-cream" : "text-cream"}`}
          >
            {title}
          </h2>
          <Link
            href="/patrocinadores"
            className="text-sm uppercase tracking-widest text-accent-bright"
          >
            {seeAll}
          </Link>
        </div>
        <ul className="flex flex-wrap items-center justify-start gap-8">
          {sponsors.map((s) => {
            const logo = mediaUrl(s.logoUrl);
            const inner = logo ? (
              // Width/height only reserve space: w-auto keeps each logo's own shape.
              <MediaImage
                src={logo}
                alt={s.name}
                width={140}
                height={48}
                className="h-12 w-auto max-w-[140px] object-contain opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0"
              />
            ) : (
              <span className={`text-sm font-semibold ${dark ? "text-cream/70" : "text-cream/85"}`}>
                {s.name}
              </span>
            );
            return (
              <li key={s.id}>
                {s.websiteUrl ? (
                  <a
                    href={s.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={s.name}
                  >
                    {inner}
                  </a>
                ) : (
                  inner
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
