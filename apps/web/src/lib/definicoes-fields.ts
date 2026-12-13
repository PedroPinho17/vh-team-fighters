import { SITE_LIMITS_COPY, siteLimitError } from "@/components/admin/site-limits-card";

const SIMPLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Optional decimal (comma or dot) inside [min, max]; blank is valid. */
function optionalNumberInRange(raw: string, min: number, max: number): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  const value = Number(trimmed.replace(",", "."));
  return Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Inline pt-PT errors for Definições gerais (null = valid), in the order the fields appear,
 * so the first invalid one gets the focus.
 */
export function definicoesFieldErrors(form: FormData): Record<string, string | null> {
  const value = (name: string) => String(form.get(name) ?? "");
  const email = value("enrollmentNotifyEmail").trim();
  const shortName = value("appShortName").trim();
  const titles = value("fightersWorldTitlesCount").trim();
  return {
    clubName: value("clubName").trim() ? null : "Indica o nome do clube.",
    appShortName: shortName.length > 12 ? SITE_LIMITS_COPY.appShortNameTooLong : null,
    enrollmentNotifyEmail:
      email && !SIMPLE_EMAIL.test(email) ? SITE_LIMITS_COPY.enrollmentEmailInvalid : null,
    associationLatitude: optionalNumberInRange(value("associationLatitude"), -90, 90)
      ? null
      : "Latitude inválida. Indica um número entre −90 e 90, ou deixa em branco.",
    associationLongitude: optionalNumberInRange(value("associationLongitude"), -180, 180)
      ? null
      : "Longitude inválida. Indica um número entre −180 e 180, ou deixa em branco.",
    associationBarDaysBefore: siteLimitError("associationBarDaysBefore", value("associationBarDaysBefore")),
    fightersWorldTitlesCount:
      !titles || (/^\d+$/.test(titles) && Number(titles) <= 999)
        ? null
        : "Indica um número inteiro entre 0 e 999, ou deixa em branco.",
  };
}
