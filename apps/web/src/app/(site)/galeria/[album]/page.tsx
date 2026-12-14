import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isGalleryAlbumCategory } from "@vh/shared";
import { getPublicModules } from "@/lib/modules";
import { publicGet } from "@/lib/api";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";
import { getSiteContent } from "@/lib/site-content";
import type { PublicGalleryItem } from "@/lib/gallery";
import { groupAlbums, otherAlbums } from "@/lib/gallery-album-view";
import { GalleryAlbumView } from "@/components/gallery-album-view";

type Params = { params: Promise<{ album: string }> };

async function loadAlbums(locale: string) {
  const items = await publicGet<PublicGalleryItem[]>("/api/public/gallery").catch(() => [] as PublicGalleryItem[]);
  return groupAlbums(items, locale);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { album: slug } = await params;
  const locale = await getRequestLocale();
  const copy = t(locale).gallery;
  const album = (await loadAlbums(locale)).find((a) => a.slug === decodeURIComponent(slug));
  return { title: album ? `${album.name} · ${copy.title}` : copy.title, description: copy.metaDescription };
}

export default async function GaleriaAlbumPage({ params }: Params) {
  if (!(await getPublicModules()).gallery) notFound();
  const { album: slug } = await params;
  const locale = await getRequestLocale();
  const copy = t(locale);
  const [albums, content] = await Promise.all([loadAlbums(locale), getSiteContent()]);
  const album = albums.find((a) => a.slug === decodeURIComponent(slug));
  if (!album) notFound();
  const g = copy.gallery;

  return (
    <div className="bg-ink pt-10 md:pt-14">
      <div className="mx-auto max-w-[1200px] px-6 pb-20">
        <GalleryAlbumView
          album={{ name: album.name, items: album.items }}
          categoryLabel={isGalleryAlbumCategory(album.category) ? g.categories[album.category] : null}
          otherAlbums={otherAlbums(albums, album.id)}
          clubName={content.settings?.clubName}
          locale={locale}
          copy={{
            allAlbums: g.allAlbums,
            shareAlbum: g.shareAlbum,
            fullscreen: g.fullscreen,
            otherAlbums: g.otherAlbums,
            photoOne: copy.novidades.photoCountOne,
            photoMany: copy.novidades.photoCount,
            videoOne: g.videoCountOne,
            videoMany: g.videoCount,
            photoNumber: g.photoNumber,
            videoNumber: g.videoNumber,
            playVideo: g.playVideo,
            close: g.close,
            previous: g.previous,
            next: g.next,
            position: g.position,
            share: g.share,
            download: g.download,
            linkCopied: g.linkCopied,
            thumbnails: g.thumbnails,
            photoAlt: g.photoAlt,
            video: g.video,
          }}
        />
      </div>
    </div>
  );
}
