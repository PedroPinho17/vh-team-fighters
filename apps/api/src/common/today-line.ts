import { formatWeekday, zonedDateParts } from "@vh/shared";

/**
 * Today's date for an assistant prompt. Without it the model cannot tell an upcoming
 * event from a past one, and has listed past events as «próximos».
 */
export function todayLine(now: Date = new Date()): string {
  return `Hoje é ${formatWeekday(now)}, ${zonedDateParts(now).ymd} (hora de Lisboa).`;
}

/** How the assistants read relative dates («próximos», «este mês»). */
export const RELATIVE_DATES_RULE =
  "Datas relativas («próximos», «futuros», «este mês», «em atraso») contam a partir de hoje. Nunca apresentes como próximo algo com data anterior a hoje; se não houver nenhum, diz que não há.";
