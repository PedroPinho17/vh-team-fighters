import { publicGet } from "@/lib/api";
import { getPublicModules } from "@/lib/modules";

export type NovidadesCounts = {
  noticias: number;
  eventos: number;
  galeria: number;
};

/** Fetch list lengths for the Novidades tab badges (module-aware). */
export async function getNovidadesCounts(): Promise<NovidadesCounts> {
  const modules = await getPublicModules();
  const [posts, events, gallery] = await Promise.all([
    modules.news
      ? publicGet<unknown[]>("/api/public/posts").catch(() => [])
      : Promise.resolve([]),
    modules.events
      ? publicGet<unknown[]>("/api/public/events").catch(() => [])
      : Promise.resolve([]),
    modules.gallery
      ? publicGet<unknown[]>("/api/public/gallery").catch(() => [])
      : Promise.resolve([]),
  ]);
  return {
    noticias: posts.length,
    eventos: events.length,
    galeria: gallery.length,
  };
}
