import { MediaImage } from "@/components/ui/media-image";
import Link from "next/link";
import { isSafeHref, type PageBlock } from "@vh/shared";
import { markdownToHtml } from "@/lib/markdown";
import { mediaUrl } from "@/lib/utils";

type PageBlocksRendererProps = {
  blocks: PageBlock[];
  className?: string;
};

function SafeBlockButton({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  const className =
    "inline-flex min-h-11 items-center border border-accent bg-accent px-4 py-2 text-sm uppercase tracking-widest text-white transition hover:bg-accent-bright";
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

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
                <MediaImage
                  src={src}
                  alt={block.alt}
                  width={1200}
                  height={800}
                  sizes="(min-width: 1200px) 1152px, 100vw"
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
                {showButton && href && block.buttonText ? (
                  <div className="mt-5">
                    <SafeBlockButton href={href}>{block.buttonText}</SafeBlockButton>
                  </div>
                ) : null}
              </aside>
            );
          }
          case "split": {
            const src = mediaUrl(block.imageUrl);
            const href =
              block.buttonHref && isSafeHref(block.buttonHref) ? block.buttonHref : null;
            const showButton = Boolean(href && block.buttonText?.trim());
            const imageFirst = block.imagePosition === "left";
            const imageCol = src ? (
              <figure className="border border-line bg-panel/40 p-2">
                <MediaImage
                  src={src}
                  alt={block.alt}
                  width={800}
                  height={600}
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="h-auto w-full max-w-full object-cover"
                />
              </figure>
            ) : null;
            const textCol = (
              <div className="flex flex-col justify-center space-y-4">
                {block.title ? (
                  <h2 className="font-display text-3xl text-cream md:text-4xl">{block.title}</h2>
                ) : null}
                <div
                  className="prose-vh text-sm leading-relaxed text-cream/75"
                  dangerouslySetInnerHTML={{ __html: markdownToHtml(block.content) }}
                />
                {showButton && href && block.buttonText ? (
                  <div>
                    <SafeBlockButton href={href}>{block.buttonText}</SafeBlockButton>
                  </div>
                ) : null}
              </div>
            );
            return (
              <section
                key={block.id}
                className="grid gap-8 md:grid-cols-2 md:items-center"
              >
                {imageFirst ? (
                  <>
                    {imageCol}
                    {textCol}
                  </>
                ) : (
                  <>
                    {textCol}
                    {imageCol}
                  </>
                )}
              </section>
            );
          }
          case "gallery": {
            const cols = block.columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";
            return (
              <section
                key={block.id}
                className={`grid grid-cols-1 gap-4 ${cols}`}
              >
                {block.items.map((item) => {
                  const src = mediaUrl(item.imageUrl);
                  if (!src) return null;
                  return (
                    <figure key={item.id} className="space-y-2">
                      <MediaImage
                        src={src}
                        alt={item.alt}
                        width={800}
                        height={600}
                        sizes="(min-width: 640px) 50vw, 100vw"
                        className="aspect-[4/3] h-auto w-full object-cover"
                      />
                      {item.caption ? (
                        <figcaption className="text-sm text-muted">{item.caption}</figcaption>
                      ) : null}
                    </figure>
                  );
                })}
              </section>
            );
          }
          case "faq":
            return (
              <section key={block.id} className="space-y-4">
                {block.title ? (
                  <h2 className="font-display text-3xl text-cream md:text-4xl">{block.title}</h2>
                ) : null}
                <div className="divide-y divide-line border border-line">
                  {block.items.map((item) => (
                    <details key={item.id} className="group px-4 py-3 open:bg-panel/40">
                      <summary className="cursor-pointer list-none font-medium text-cream outline-none marker:content-none focus-visible:ring-2 focus-visible:ring-accent/60 [&::-webkit-details-marker]:hidden">
                        <span className="flex min-h-11 items-center justify-between gap-3">
                          <span>{item.question}</span>
                          <span
                            aria-hidden
                            className="text-muted transition group-open:rotate-45"
                          >
                            +
                          </span>
                        </span>
                      </summary>
                      <div
                        className="prose-vh pb-3 pt-1 text-sm leading-relaxed text-cream/75"
                        dangerouslySetInnerHTML={{ __html: markdownToHtml(item.answer) }}
                      />
                    </details>
                  ))}
                </div>
              </section>
            );
          case "stats":
            return (
              <section key={block.id} className="space-y-5">
                {block.title ? (
                  <h2 className="font-display text-3xl text-cream md:text-4xl">{block.title}</h2>
                ) : null}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {block.items.map((item) => (
                    <article
                      key={item.id}
                      className="border border-line bg-panel/50 px-5 py-6"
                    >
                      <p className="font-display text-4xl tracking-wide text-accent md:text-5xl">
                        {item.value}
                      </p>
                      <p className="mt-2 text-sm font-medium text-cream">{item.caption}</p>
                      {item.note ? (
                        <p className="mt-1 text-xs leading-relaxed text-muted">{item.note}</p>
                      ) : null}
                    </article>
                  ))}
                </div>
              </section>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
