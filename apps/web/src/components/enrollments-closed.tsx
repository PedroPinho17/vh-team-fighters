export const ENROLLMENTS_CLOSED_MESSAGE =
  "As inscrições online estão temporariamente fechadas. Contacta-nos por telefone ou email.";

/** Shown instead of the enrollment form when the «enrollments» module is disabled. */
export function EnrollmentsClosed() {
  return (
    <p role="status" className="border border-line bg-panel p-6 text-cream/85">
      {ENROLLMENTS_CLOSED_MESSAGE}
    </p>
  );
}
