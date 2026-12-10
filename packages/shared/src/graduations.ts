/** Lifecycle of a graduation call-up session. */
export const GRADUATION_SESSION_STATUSES = ["DRAFT", "NOTIFIED", "COMPLETED"] as const;
export type GraduationSessionStatus = (typeof GRADUATION_SESSION_STATUSES)[number];

/** Outcome of one athlete in a graduation session. */
export const GRADUATION_CANDIDATE_OUTCOMES = [
  "PENDING",
  "PASSED",
  "FAILED",
  "ABSENT",
] as const;
export type GraduationCandidateOutcome = (typeof GRADUATION_CANDIDATE_OUTCOMES)[number];

/** Six-digit CSS hex colour for belt / rank pills. */
export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR_PATTERN.test(value);
}

export function isGraduationSessionStatus(value: unknown): value is GraduationSessionStatus {
  return (
    typeof value === "string" &&
    (GRADUATION_SESSION_STATUSES as readonly string[]).includes(value)
  );
}

export function isGraduationCandidateOutcome(
  value: unknown,
): value is GraduationCandidateOutcome {
  return (
    typeof value === "string" &&
    (GRADUATION_CANDIDATE_OUTCOMES as readonly string[]).includes(value)
  );
}

/** One-click default belt scale (lowest → highest). */
export const DEFAULT_BELT_PRESET: ReadonlyArray<{
  name: string;
  colorHex: string;
  sortOrder: number;
}> = [
  { name: "Branco", colorHex: "#F8FAFC", sortOrder: 0 },
  { name: "Amarelo", colorHex: "#FACC15", sortOrder: 1 },
  { name: "Laranja", colorHex: "#F97316", sortOrder: 2 },
  { name: "Verde", colorHex: "#22C55E", sortOrder: 3 },
  { name: "Azul", colorHex: "#2563EB", sortOrder: 4 },
  { name: "Roxo", colorHex: "#9333EA", sortOrder: 5 },
  { name: "Castanho", colorHex: "#78350F", sortOrder: 6 },
  { name: "Preto", colorHex: "#18181B", sortOrder: 7 },
];

/**
 * Next rank after `currentRankId` in an ordered scale (ascending sortOrder).
 * Ungraded (null) → first rank. Already at top → same rank (caller may flag alreadyTopRank).
 */
export function nextRankId(
  ranks: ReadonlyArray<{ id: string; sortOrder: number }>,
  currentRankId: string | null,
): { targetRankId: string | null; alreadyTopRank: boolean } {
  const ordered = [...ranks].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  if (ordered.length === 0) return { targetRankId: null, alreadyTopRank: false };
  if (currentRankId == null) {
    return { targetRankId: ordered[0]!.id, alreadyTopRank: false };
  }
  const index = ordered.findIndex((rank) => rank.id === currentRankId);
  if (index < 0) return { targetRankId: ordered[0]!.id, alreadyTopRank: false };
  if (index >= ordered.length - 1) {
    return { targetRankId: currentRankId, alreadyTopRank: true };
  }
  return { targetRankId: ordered[index + 1]!.id, alreadyTopRank: false };
}
