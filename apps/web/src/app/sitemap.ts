import type { MetadataRoute } from "next";
import { publicGet } from "@/lib/api";
import { getPublicModules, isPathEnabled } from "@/lib/modules";

export const dynamic = "force-dynamic";

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

type Post = { slug: string; publishedAt?: string | null; updatedAt?: string };
type Event = { id: string; date: string; updatedAt?: string };
type CustomPage = { slug: string; title: string; updatedAt?: string };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const modules = await getPublicModules();
  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/lutadores",
    "/coaches",
    "/horarios",
    "/modalidades",
    "/historia",
    "/eventos",
    "/noticias",
    "/galeria",
    "/associacao",
    "/associacao/ementa",
    "/patrocinadores",
    "/contactos",
    "/privacidade",
  ]
    .filter((path) => {
      if (path === "/historia" && !modules.history) return false;
      return isPathEnabled(path, modules);
    })
    .map((path) => ({
      url: `${siteUrl}${path}`,
      changeFrequency: path === "" ? "weekly" : "weekly",
      priority: path === "" ? 1 : 0.7,
    }));

  type PublicGraduationModality = { modalityId: string; ranks: unknown[] };

  const [posts, events, customPages, publicGraduations] = await Promise.all([
    modules.news
      ? publicGet<Post[]>("/api/public/posts").catch(() => [] as Post[])
      : ([] as Post[]),
    modules.events
      ? publicGet<Event[]>("/api/public/events").catch(() => [] as Event[])
      : ([] as Event[]),
    publicGet<CustomPage[]>("/api/public/custom-pages").catch(() => [] as CustomPage[]),
    publicGet<PublicGraduationModality[]>("/api/public/graduations").catch(
      () => [] as PublicGraduationModality[],
    ),
  ]);

  const postRoutes: MetadataRoute.Sitemap = posts.map((p) => ({
    url: `${siteUrl}/noticias/${p.slug}`,
    lastModified: p.publishedAt ? new Date(p.publishedAt) : undefined,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const eventRoutes: MetadataRoute.Sitemap = events.map((e) => ({
    url: `${siteUrl}/eventos/${e.id}`,
    lastModified: e.date ? new Date(e.date) : undefined,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  const customPageRoutes: MetadataRoute.Sitemap = customPages.map((page) => ({
    url: `${siteUrl}/${page.slug}`,
    lastModified: page.updatedAt ? new Date(page.updatedAt) : undefined,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  const graduacoesRoutes: MetadataRoute.Sitemap =
    publicGraduations.length > 0
      ? [
          {
            url: `${siteUrl}/graduacoes`,
            changeFrequency: "weekly",
            priority: 0.6,
          },
        ]
      : [];

  return [
    ...staticRoutes,
    ...postRoutes,
    ...eventRoutes,
    ...customPageRoutes,
    ...graduacoesRoutes,
  ];
}
