import { publicGet } from "@/lib/api";
import { mediaUrl } from "@/lib/utils";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).coaches;
  return { title: copy.title, description: copy.metaDescription };
}

type Person = {
  id: string;
  name: string;
  bio: string;
  titles: string[];
  photoKey?: string | null;
};

export default async function CoachesPage() {
  const copy = t(await getRequestLocale()).coaches;
  const people = await publicGet<Person[]>("/api/public/people?role=COACH").catch(() => [] as Person[]);

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-6xl px-5 pb-20">
        <h1 className="font-display text-6xl tracking-wide text-cream">{copy.title}</h1>
        <p className="mt-3 max-w-2xl text-cream/70">{copy.intro}</p>
        {people.length ? (
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {people.map((p) => {
              const photo = mediaUrl(p.photoKey);
              return (
                <article
                  key={p.id}
                  className="grid gap-0 border border-line bg-panel md:grid-cols-[220px_1fr]"
                >
                  <div
                    className="min-h-52 bg-panel-2 bg-cover bg-center"
                    style={{
                      backgroundImage: photo
                        ? `url(${photo})`
                        : "none",
                    }}
                    role={photo ? "img" : undefined}
                    aria-label={photo ? p.name : undefined}
                  />
                  <div className="p-6">
                    <h2 className="font-display text-3xl text-cream">{p.name}</h2>
                    <p className="mt-3 text-sm leading-relaxed text-cream/70">{p.bio}</p>
                    {!!p.titles?.length && (
                      <p className="mt-4 text-xs uppercase tracking-widest text-accent-bright">
                        {p.titles.join(" · ")}
                      </p>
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
