import { parseChatBlocks, type ChatSegment } from "@/lib/public-chat";

function Inline({ segments }: { segments: ChatSegment[] }) {
  return (
    <>
      {segments.map((seg, i) =>
        seg.bold ? (
          <strong key={i} className="font-semibold text-cream">
            {seg.text}
          </strong>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}

/** Assistant reply: paragraphs, lists and **bold** rendered by React elements (never HTML). */
export function PublicChatMessage({ text }: { text: string }) {
  const blocks = parseChatBlocks(text);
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