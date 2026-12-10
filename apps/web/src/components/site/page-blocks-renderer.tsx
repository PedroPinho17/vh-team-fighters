import Link from "next/link";
import { isSafeHref, type PageBlock } from "@vh/shared";
import { markdownToHtml } from "@/lib/markdown";
import { mediaUrl } from "@/lib/utils";

type PageBlocksRendererProps = {
  blocks: PageBlock[];
  className?: string;
};

export function PageBlocksRenderer({ blocks, className }: PageBlocksRendererProps) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null;

  return (
    <div className={className ?? "mt-10 space-y-10"}>
      {blocks.map((block) => {
        switch (block.type) {
          case "heading":
            return block.level === 3 ? (
              <h3 key={block.id} className="font-display text-2xl text-cream md:text-3xl">
                {block.text}
              </h3>
            ) : (
              <h2 key={block.id} className="font-display text-3xl text-cream md:text-4xl">
                {block.text}
              </h2>
            );
          case "text":
            return (
              <div
                key={block.id}
                className="prose-vh text-sm leading-relaxed text-cream/75"
                dangerouslySetInnerHTML={{ __html: markdownToHtml(block.content) }}
              />
            );
          case "image": {
            const src = mediaUrl(block.imageUrl);
            if (!src) return null;
            return (
              <figure key={block.id} className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- CMS media keys / absolute https */}
                <img
                  src={src}
                  alt={block.alt}
                  className="h-auto w-full max-w-full object-cover"
                />
                {block.caption ? (
                  <figcaption className="text-center text-sm text-muted">{block.caption}</figcaption>
                ) : null}
              </figure>
            );
          }
          case "callout": {
            const href =
              block.buttonHref && isSafeHref(block.buttonHref) ? block.buttonHref : null;
            const showButton = Boolean(href && block.buttonText?.trim());
            return (
              <aside
                key={block.id}
                className="border border-accent/40 bg-panel px-5 py-6 sm:px-8 sm:py-8"
              >
                {block.title ? (
                  <p className="font-display text-2xl text-cream">{block.title}</p>
                ) : null}
                <p className={`text-sm leading-relaxed text-cream/80 ${block.title ? "mt-3" : ""}`}>
                  {block.text}
                </p>
                {showButton && href ? (
                  <div className="mt-5">
                    {href.startsWith("/") ? (
                      <Link
                        href={href}
                        className="inline-flex min-h-11 items-center border border-accent bg-accent px-4 py-2 text-sm uppercase tracking-widest text-white transition hover:bg-accent-bright"
                      >
                        {block.buttonText}
                      </Link>
                    ) : (
                      <a
                        href={href}
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center border border-accent bg-accent px-4 py-2 text-sm uppercase tracking-widest text-white transition hover:bg-accent-bright"
                      >
                        {block.buttonText}
                      </a>
                    )}
                  </div>
                ) : null}
              </aside>
            );
          }
          default:
            return null;
        }
      })}
    </div>
  );
}
