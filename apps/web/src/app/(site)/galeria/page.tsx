import { notFound } from "next/navigation";
import { getPublicModules } from "@/lib/modules";
import { publicGet } from "@/lib/api";
import { GalleryGrid } from "@/components/gallery-grid";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).gallery;
  return { title: copy.title, description: copy.metaDescription };
}

type Item = {
  id: string;
  imageKey: string;
  alt?: string | null;
  album?: string | null;
};

export default async function GaleriaPage() {
  if (!(await getPublicModules()).gallery) notFound();
  const copy = t(await getRequestLocale()).gallery;
  const items = await publicGet<Item[]>("/api/public/gallery").catch(() => [] as Item[]);

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-6xl px-5 pb-20">
        <h1 className="font-display text-6xl tracking-wide text-cream">{copy.title}</h1>
        <p className="mt-3 max-w-2xl text-cream/70">{copy.intro}</p>
        <GalleryGrid
          items={items}
          labels={{
            empty: copy.empty,
            photoAlt: copy.photoAlt,
            enlarged: copy.enlarged,
            close: copy.close,
            previous: copy.previous,
            next: copy.next,
            position: copy.position,
          }}
        />
      </div>
    </div>
  );
}
