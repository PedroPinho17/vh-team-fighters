import { formatCentsAsEuros, formatCentsInput, type GraduationSessionStatus } from "@vh/shared";

export type GraduacoesTab = "atletas" | "convocatorias" | "escalas";

export const GRADUACOES_TABS: ReadonlyArray<{ id: GraduacoesTab; label: string }> = [
  { id: "atletas", label: "Atletas e graduações" },
  { id: "convocatorias", label: "Convocatórias" },
  { id: "escalas", label: "Escalas de cintos" },
];

export const SESSION_STATUS_LABEL: Record<GraduationSessionStatus, string> = {
  DRAFT: "Rascunho",
  NOTIFIED: "Notificada",
  COMPLETED: "Concluída",
};

export const OUTCOME_LABEL = {
  PENDING: "Por decidir",
  PASSED: "Passou",
  FAILED: "Não passou",
  ABSENT: "Faltou",
} as const;

export type RankRef = {
  id: string;
  name: string;
  colorHex: string;
  sortOrder: number;
};

export type AthleteGraduationRow = {
  memberId: string;
  fullName: string;
  currentRank: RankRef | null;
  nextRank: (RankRef & { alreadyTopRank?: boolean }) | null;
  promotedAt: string | null;
  showOnPublicPage: boolean;
  /** Recorded publication consent (RGPD): required to show the graduation on the site. */
  publicationConsent?: boolean;
  notes: string | null;
  passedSessionsCount: number;
};

export type SessionListRow = {
  id: string;
  title: string;
  examDate: string;
  examTime: string | null;
  location: string | null;
  priceCents: number;
  status: GraduationSessionStatus;
  modalityId: string;
  candidateCounts: {
    total: number;
    passed: number;
    failed: number;
    absent: number;
    pending: number;
  };
};

export function rankDisplayName(rank: RankRef | null | undefined): string {
  return rank?.name?.trim() || "Sem graduação";
}

export function formatExamPrice(priceCents: number): string {
  if (!priceCents || priceCents <= 0) return "Gratuito";
  return formatCentsAsEuros(priceCents) || "Gratuito";
}

export function eurosToCents(raw: string): number {
  const normalized = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!normalized) return 0;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100);
}

export function centsToEurosInput(cents: number): string {
  if (!cents) return "0";
  return formatCentsInput(cents, { locale: "pt-PT" });
}

export function defaultNotifyCopy(input: {
  modalityName: string;
  examDate: string;
  examTime?: string | null;
  location?: string | null;
  priceCents: number;
}): { subject: string; message: string } {
  const when = [input.examDate, input.examTime?.trim()].filter(Boolean).join(" · ");
  const where = input.location?.trim() ? ` Local: ${input.location.trim()}.` : "";
  const priceLabel = formatExamPrice(input.priceCents);
  return {
    subject: `Convocatória de graduação — ${input.modalityName} (${input.examDate})`,
    message: `Olá {nome},\n\nFoste convocado(a) para a graduação de ${input.modalityName} em ${when}.${where} Preço: ${priceLabel}.\n\nCumprimentos,\n{clube}`,
  };
}

export function promotionBannerText(
  promoted: Array<{ memberName: string; newRankName: string }>,
  warnings: string[] = [],
): string {
  const base = !promoted.length
    ? "Resultados guardados. Nenhuma promoção automática."
    : `Promovidos automaticamente: ${promoted
        .map((row) => `${row.memberName} → ${row.newRankName}`)
        .join("; ")}.`;
  if (!warnings.length) return base;
  return `${base} Avisos: ${warnings.join(" ")}`;
}

export function selectAllMemberIds(rows: ReadonlyArray<{ memberId: string }>): string[] {
  return rows.map((row) => row.memberId);
}
