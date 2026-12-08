import { formatEuroDisplay } from "@/lib/billing-ui";
import {
  type RegistrationStatus,
  registrationBadgeClass,
  registrationBadgeDescription,
  registrationBadgeText,
} from "@/lib/registrations";

const BADGE =
  "inline-block whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider";

/** «Paga», «Por pagar · 25,00 €», «Anterior à app», «Isenta» or «Sem registo». */
export function RegistrationBadge({
  status,
  owedCents = 0,
  note,
}: {
  status: RegistrationStatus;
  owedCents?: number;
  note?: string | null;
}) {
  const description = registrationBadgeDescription(status, owedCents, note);
  return (
    <span
      className={`${BADGE} ${registrationBadgeClass(status)}`}
      title={description}
      aria-label={description}
    >
      {registrationBadgeText(status, owedCents)}
    </span>
  );
}

/**
 * Amber «Taxa de inscrição por pagar» next to a name in the athletes list. The API only
 * flags a registration that is still owed, so «Anterior à app» and «Isenta» never show it.
 */
export function RegistrationDebtBadge({
  registrationDebt,
  registrationDebtCents,
}: {
  registrationDebt?: boolean;
  registrationDebtCents?: number;
}) {
  if (!registrationDebt) return null;
  const description =
    typeof registrationDebtCents === "number" && registrationDebtCents > 0
      ? `Taxa de inscrição de ${formatEuroDisplay(registrationDebtCents)} ainda não paga`
      : "Taxa de inscrição ainda não paga";
  return (
    <span
      className={`ml-2 ${BADGE} border-amber-400/40 bg-amber-500/10 text-amber-100`}
      title={description}
      aria-label={description}
    >
      Taxa de inscrição por pagar
    </span>
  );
}
