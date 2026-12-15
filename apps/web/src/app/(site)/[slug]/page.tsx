import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { PageBlock } from "@vh/shared";
import { PageBlocksRenderer } from "@/components/site/page-blocks-renderer";
import { publicGet } from "@/lib/api";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

type CustomPagePayload = {
  id: string;
  slug: string;
  status: "DRAFT" | "PUBLISHED";
  title: string;
  intro: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  blocks: PageBlock[];
  updatedAt: string;
};

type PageProps = {
  params: Promise<{ slug: string }>;
};

async function loadPublishedPage(slug: string): Promise<CustomPagePayload | null> {
  try {
    return await publicGet<CustomPagePayload>(
      `/api/public/custom-pages/${encodeURIComponent(slug)}`,
      // No timeout: a failure here answers 404, never for a page that exists.
      { tags: ["pages"], timeoutMs: 0 },
    );
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await loadPublishedPage(slug);
  if (!page) return { title: "Página não encontrada" };
  return {
    title: page.seoTitle?.trim() || page.title,
    description: page.seoDescription?.trim() || page.intro || undefined,
    openGraph: {
      title: page.seoTitle?.trim() || page.title,
      description: page.seoDescription?.trim() || page.intro || undefined,
    },
  };
}

export default async function CustomPublicPage({ params }: PageProps) {
  const { slug } = await params;
  const [page, locale] = await Promise.all([loadPublishedPage(slug), getRequestLocale()]);
  if (!page || page.status !== "PUBLISHED") notFound();
  const messages = t(locale);

  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <p className="mb-6 text-sm text-muted">
        <Link href="/" className="underline hover:text-accent-bright">
          {messages.common.backHome}
        </Link>
      </p>

      <h1 className="font-display text-4xl text-cream md:text-5xl">{page.title}</h1>
      {page.intro?.trim() ? <p className="mt-3 text-sm text-muted">{page.intro}</p> : null}

      <PageBlocksRenderer blocks={page.blocks ?? []} />
    </div>
  );
}
