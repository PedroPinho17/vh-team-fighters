import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).fighters;
  return { title: copy.title, description: copy.metaDescription };
}

type Person = {
  id: string;
  name: string;
  bio: string;
  weightKg?: number | null;
  titles: string[];
  photoKey?: string | null;
};

export default async function LutadoresPage() {
  const copy = t(await getRequestLocale()).fighters;
  const people = await publicGet<Person[]>("/api/public/people?role=FIGHTER").catch(() => [] as Person[]);

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-6xl px-5 pb-20">
        <h1 className="font-display text-6xl tracking-wide text-cream">{copy.title}</h1>
        <p className="mt-3 max-w-2xl text-cream/70">{copy.intro}</p>
        {people.length ? (
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => {
              const photo = mediaUrl(p.photoKey);
              return (
                <article key={p.id} className="overflow-hidden border border-line bg-panel">
                  <div
                    className="h-56 bg-panel-2 bg-cover bg-center"
                    style={{
                      backgroundImage: photo
                        ? `url(${photo})`
                        : "none",
                    }}
                    role={photo ? "img" : undefined}
                    aria-label={photo ? p.name : undefined}
                  />
                  <div className="p-5">
                    <h2 className="font-display text-3xl text-cream">{p.name}</h2>
                    {p.weightKg != null && (
                      <p className="mt-1 text-sm uppercase tracking-widest text-accent-bright">
                        {p.weightKg} kg
                      </p>
                    )}
                    <p className="mt-3 text-sm text-cream/70">{p.bio}</p>
                    {!!p.titles?.length && (
                      <ul className="mt-4 flex flex-wrap gap-2">
                        {p.titles.map((title) => (
                          <li key={title} className="border border-line-strong px-2 py-1 text-xs text-cream/80">
                            {title}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-12 text-muted">{copy.empty}</p>
        )}
      </div>
    </div>
  );
}
