import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

/** Shown instead of the enrollment form when the «enrollments» module is disabled. */
export function EnrollmentsClosed({ locale = "pt" }: { locale?: PublicLocale }) {
  return (
    <p role="status" className="border border-line bg-panel p-6 text-cream/85">
      {t(locale).enrollment.closed}
    </p>
  );
}
