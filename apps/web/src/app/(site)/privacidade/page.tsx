import type { Metadata } from "next";
import Link from "next/link";
import { getSiteContent, pageOf } from "@/lib/site-content";
import { markdownToHtml } from "@/lib/markdown";

export async function generateMetadata(): Promise<Metadata> {
  const content = await getSiteContent();
  const page = pageOf(content, "privacidade");
  return {
    title: page?.seoTitle ?? page?.title ?? "Política de privacidade — VH Team Fighters",
    description:
      page?.seoDescription ??
      "Informação sobre o tratamento de dados pessoais no site VH Team Fighters.",
  };
}

export default async function PrivacidadePage() {
  const content = await getSiteContent();
  const page = pageOf(content, "privacidade");
  const title = page?.title ?? "Política de privacidade";
  const intro = page?.intro;
  const html = page?.bodyMarkdown
    ? markdownToHtml(page.bodyMarkdown)
    : "<p>A política de privacidade estará disponível em breve.</p>";

  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <p className="mb-6 text-sm text-cream/50">
        <Link href="/" className="underline hover:text-accent">
          Voltar ao início
        </Link>
      </p>

      <h1 className="font-display text-4xl text-cream md:text-5xl">{title}</h1>
      {intro && <p className="mt-3 text-sm text-cream/50">{intro}</p>}

      <div
        className="prose-vh mt-10 text-sm leading-relaxed text-cream/75"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
