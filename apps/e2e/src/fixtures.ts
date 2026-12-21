/** Unique tag of this run: data created by the tests carries it, so runs never collide. */
export const RUN_ID = process.env.E2E_RUN_ID ?? new Date().toISOString().replace(/\D/g, "").slice(2, 14);

export function unique(label: string): string {
  return `${label} ${RUN_ID}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Classes the global setup adds to the seed schedule (one per modality). */
export const SCHEDULE_FIXTURE = [
  {
    modalitySlug: "boxe",
    modalityName: "Boxe",
    day: "TUESDAY",
    startTime: "10:00",
    endTime: "11:00",
    note: "Turma E2E de boxe",
  },
  {
    modalitySlug: "kickboxing",
    modalityName: "Kickboxing",
    day: "THURSDAY",
    startTime: "10:00",
    endTime: "11:00",
    note: "Turma E2E de kickboxing",
  },
] as const;
