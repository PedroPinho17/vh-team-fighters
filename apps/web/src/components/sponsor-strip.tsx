import { mediaUrl } from "@/lib/utils";
import type { PublicSponsor } from "@/lib/site-content";

type Props = {
  sponsors: PublicSponsor[];
  title?: string;
  tone?: "dark" | "light";
};

export function SponsorStrip({
  sponsors,
  title = "Patrocinadores",
  tone = "dark",
}: Props) {
  if (!sponsors.length) return null;
  const dark = tone === "dark";

  return (
    <section className={dark ? "border-t border-white/10 bg-ink" : "bg-cream text-ink"}>
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2
            className={`font-display text-3xl tracking-wide ${dark ? "text-cream" : "text-ink"}`}
          >
            {title}
          </h2>
          <a
            href="/patrocinadores"
            className="text-sm uppercase tracking-widest text-accent"
          >
            Ver todos
          </a>
        </div>
        <ul className="flex flex-wrap items-center justify-start gap-8">
          {sponsors.map((s) => {
            const logo = mediaUrl(s.logoUrl);
            const inner = logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt={s.name}
                className="h-12 w-auto max-w-[140px] object-contain opacity-90 transition hover:opacity-100"
              />
            ) : (
              <span className={`text-sm font-semibold ${dark ? "text-cream/70" : "text-ink/70"}`}>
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
