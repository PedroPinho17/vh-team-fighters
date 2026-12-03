import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

export const ENROLLMENTS_CLOSED_MESSAGE =
  "As inscrições online estão temporariamente fechadas. Contacta-nos por telefone ou email.";

/** Shown instead of the enrollment form when the «enrollments» module is disabled. */
export function EnrollmentsClosed({ locale = "pt" }: { locale?: PublicLocale }) {
  return (
    <p role="status" className="border border-line bg-panel p-6 text-cream/85">
      {locale === "pt" ? ENROLLMENTS_CLOSED_MESSAGE : t(locale).enrollment.closed}
    </p>
  );
}
