import { OUTCOME_LABEL, type RankRef, type SessionListRow } from "@/lib/graduacoes-admin";

export type ModalityOption = { id: string; name: string };

export type HistoryItem = {
  sessionId: string;
  sessionTitle: string;
  examDate: string | null;
  outcome: keyof typeof OUTCOME_LABEL;
  awardedRank: RankRef | null;
};

export type SessionDetail = SessionListRow & {
  notes: string | null;
  notificationId: string | null;
  candidates: Array<{
    memberId: string;
    memberName: string;
    startingRank: RankRef | null;
    targetRank: RankRef | null;
    outcome: keyof typeof OUTCOME_LABEL;
    awardedRank: RankRef | null;
    notes: string | null;
  }>;
};

export type NotifyResult = {
  emailCount: number;
  whatsappCount: number;
  skippedCount: number;
  recipients: Array<{ memberId: string; fullName: string; whatsappLink?: string | null }>;
};

export type ResultsPayload = {
  passedCount: number;
  failedCount: number;
  absentCount: number;
  pendingCount: number;
  promotedMembers: Array<{
    memberId: string;
    memberName: string;
    newRankName: string;
    colorHex: string;
  }>;
  warnings?: string[];
};

/** One row of the results form of a session. */
export type ResultsRow = {
  memberId: string;
  outcome: "PENDING" | "PASSED" | "FAILED" | "ABSENT";
  awardedRankId: string;
  notes: string;
};
