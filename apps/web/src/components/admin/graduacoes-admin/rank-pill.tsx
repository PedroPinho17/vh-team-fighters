import { rankDisplayName, type RankRef } from "@/lib/graduacoes-admin";

export function RankPill({ rank }: { rank: RankRef | null }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-cream">
      <span
        className="inline-block size-3 rounded-full border border-line"
        style={{ backgroundColor: rank?.colorHex ?? "#F8FAFC" }}
        aria-hidden
      />
      {rankDisplayName(rank)}
    </span>
  );
}
