"use client";

import { useGraduacoesData } from "./use-graduacoes-data";
import { useAthleteEditing } from "./use-athlete-editing";
import { useGraduationSessions } from "./use-graduation-sessions";
import { useRankScale } from "./use-rank-scale";

/** State and actions of Graduações; the parts in this folder render it. */
export function useGraduacoesAdmin() {
  const base = useGraduacoesData();
  return {
    ...base,
    ...useAthleteEditing(base),
    ...useGraduationSessions(base),
    ...useRankScale(base),
  };
}

export type GraduacoesState = ReturnType<typeof useGraduacoesAdmin>;
