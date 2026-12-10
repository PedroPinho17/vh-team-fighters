import { notFound } from "next/navigation";
import { getPublicModules } from "@/lib/modules";
import { publicGet } from "@/lib/api";
import { GalleryAlbums } from "@/components/gallery-albums";
import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/locale-server";
import { getFormat } from "@/lib/format";
import { t } from "@/lib/i18n";
import { NovidadesHeader } from "@/components/novidades-header";
import { getNovidadesCounts } from "@/lib/novidades-counts";
import { getSiteContent } from "@/lib/site-content";

export async function generateMetadata(): Promise<Metadata> {
  const copy = t(await getRequestLocale()).gallery;
  return { title: copy.title, description: copy.metaDescription };
}

type Item = {
  id: string;
  imageKey: string;
  alt?: string | null;
  album?: string | null;
  createdAt?: string | null;
};

export default async function GaleriaPage() {
  if (!(await getPublicModules()).gallery) notFound();
  const locale = await getRequestLocale();
  const copy = t(locale);
  const { formatDate } = getFormat(locale);
  const [items, counts, content] = await Promise.all([
    publicGet<Item[]>("/api/public/gallery").catch(() => [] as Item[]),
    getNovidadesCounts(),
    getSiteContent(),
  ]);

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-[1200px] px-6 pb-20">
        <NovidadesHeader locale={locale} active="galeria" counts={counts} />
        <GalleryAlbums
          items={items}
          labels={{
            empty: copy.gallery.empty,
            photoAlt: copy.gallery.photoAlt,
            enlarged: copy.gallery.enlarged,
            close: copy.gallery.close,
            previous: copy.gallery.previous,
            next: copy.gallery.next,
            position: copy.gallery.position,
          }}
          albumCopy={{
            photoCount: copy.novidades.photoCount,
            photoCountOne: copy.novidades.photoCountOne,
            albumsLabel: copy.novidades.albumsLabel,
            allAlbums: copy.novidades.allAlbums,
            openAlbum: copy.novidades.openAlbum,
          }}
          clubName={content.settings?.clubName}
          formatDate={formatDate}
        />
      </div>
    </div>
  );
}
