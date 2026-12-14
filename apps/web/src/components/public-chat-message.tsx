import Link from "next/link";
import { parseChatBlocks, type ChatSegment } from "@/lib/public-chat";
import { isExternalHref, isModalityOnlyItem, type ChatModality } from "@/lib/public-chat-rich";

const LINK_CLASS = "font-semibold text-accent-bright underline underline-offset-2 hover:text-cream";

function Inline({ segments }: { segments: ChatSegment[] }) {
  return (
    <>
      {segments.map((seg, i) => {
        if (seg.href) {
          return isExternalHref(seg.href) ? (
            <a key={i} href={seg.href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
              {seg.text}
            </a>
          ) : seg.href.startsWith("/") ? (
            <Link key={i} href={seg.href} className={LINK_CLASS}>
              {seg.text}
            </Link>
          ) : (
            <a key={i} href={seg.href} className={LINK_CLASS}>
              {seg.text}
            </a>
          );
        }
        return seg.bold ? (
          <strong key={i} className="font-semibold text-cream">
            {seg.text}
          </strong>
        ) : (
          <span key={i}>{seg.text}</span>
        );
      })}
    </>
  );
}

const plain = (segments: ChatSegment[]) => segments.map((s) => s.text).join("");

type Props = {
  text: string;
  /** Modalities already shown as pills: a list that only names them is left out. */
  pillModalities?: readonly ChatModality[];
};

/** Assistant reply: paragraphs, lists, **bold** and safe links rendered by React elements (never HTML). */
export function PublicChatMessage({ text, pillModalities = [] }: Props) {
  const blocks = parseChatBlocks(text).filter(
    (block) =>
      !(
        pillModalities.length &&
        block.type === "list" &&
        block.items.every((item) => isModalityOnlyItem(plain(item), pillModalities))
      ),
  );
  return (
    <div className="space-y-2 break-words">
      {blocks.map((block, bi) => {
        if (block.type === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List
              key={bi}
              className={`space-y-0.5 pl-5 marker:text-accent-bright ${block.ordered ? "list-decimal" : "list-disc"}`}
            >
              {block.items.map((item, ii) => (
                <li key={ii}>
                  <Inline segments={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={bi}>
            {block.lines.map((line, li) => (
              <span key={li}>
                {li > 0 ? <br /> : null}
                <Inline segments={line} />
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
