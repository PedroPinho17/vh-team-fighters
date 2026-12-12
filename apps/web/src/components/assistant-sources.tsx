import { FileText } from "lucide-react";
import type { AssistantSource } from "@/lib/assistant-sources";

/** «Fontes» under an answer: each cited document opens at its page in a new window. */
export function AssistantSources({
  sources,
  title,
  pageShort,
  opensNewWindow,
}: {
  sources: readonly AssistantSource[];
  title: string;
  pageShort: string;
  opensNewWindow: string;
}) {
  if (!sources.length) return null;
  return (
    <div className="mt-2 border-t border-line pt-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</p>
      <ul className="mt-1 space-y-0.5">
        {sources.map((source) => (
          <li key={`${source.url}`}>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-8 items-center gap-1.5 text-xs text-accent-bright underline-offset-2 hover:text-cream hover:underline"
            >
              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                {source.title}, {pageShort} {source.page}
              </span>
              <span className="sr-only">{opensNewWindow}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
