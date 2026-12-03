import type { Metadata } from "next";
import Link from "next/link";
import {
  PRIVACY_POLICY_INTRO,
  PRIVACY_POLICY_MARKDOWN,
  PRIVACY_POLICY_SEO_DESCRIPTION,
  PRIVACY_POLICY_SEO_TITLE,
  PRIVACY_POLICY_TITLE,
} from "@vh/shared";
import { getSiteContent, pageOf } from "@/lib/site-content";
import { markdownToHtml } from "@/lib/markdown";

/**
 * CMS page "privacidade" when it has content; otherwise the full built-in policy,
 * so the policy the enrollment form asks people to accept is always shown
 * (e.g. in production before the CMS is filled).
 */
async function getPrivacyPage() {
  const page = pageOf(await getSiteContent(), "privacidade");
  if (page?.bodyMarkdown?.trim()) {
    return {
      title: page.title || PRIVACY_POLICY_TITLE,
      intro: page.intro ?? null,
      markdown: page.bodyMarkdown,
      seoTitle: page.seoTitle ?? page.title ?? PRIVACY_POLICY_SEO_TITLE,
      seoDescription: page.seoDescription ?? PRIVACY_POLICY_SEO_DESCRIPTION,
    };
  }
  return {
    title: PRIVACY_POLICY_TITLE,
    intro: PRIVACY_POLICY_INTRO,
    markdown: PRIVACY_POLICY_MARKDOWN,
    seoTitle: PRIVACY_POLICY_SEO_TITLE,
    seoDescription: PRIVACY_POLICY_SEO_DESCRIPTION,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPrivacyPage();
  return { title: page.seoTitle, description: page.seoDescription };
}

export default async function PrivacidadePage() {
  const page = await getPrivacyPage();
  const html = markdownToHtml(page.markdown);

  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <p className="mb-6 text-sm text-muted">
        <Link href="/" className="underline hover:text-accent-bright">
          Voltar ao início
        </Link>
      </p>

      <h1 className="font-display text-4xl text-cream md:text-5xl">{page.title}</h1>
      {page.intro && <p className="mt-3 text-sm text-muted">{page.intro}</p>}

      <div
        className="prose-vh mt-10 text-sm leading-relaxed text-cream/75"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
