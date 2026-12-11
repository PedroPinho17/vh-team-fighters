import { SITE_LIMITS_COPY, siteLimitError } from "@/components/admin/site-limits-card";

const SIMPLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Inline pt-PT errors for the limit / notification fields of Definições (null = valid). */
export function definicoesFieldErrors(form: FormData): Record<string, string | null> {
  const email = String(form.get("enrollmentNotifyEmail") ?? "").trim();
  const shortName = String(form.get("appShortName") ?? "").trim();
  return {
    associationBarDaysBefore: siteLimitError(
      "associationBarDaysBefore",
      String(form.get("associationBarDaysBefore") ?? ""),
    ),
    enrollmentNotifyEmail:
      email && !SIMPLE_EMAIL.test(email) ? SITE_LIMITS_COPY.enrollmentEmailInvalid : null,
    appShortName: shortName.length > 12 ? SITE_LIMITS_COPY.appShortNameTooLong : null,
  };
}
