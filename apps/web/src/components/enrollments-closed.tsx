export const ENROLLMENTS_CLOSED_MESSAGE =
  "As inscrições online estão temporariamente fechadas. Contacta-nos por telefone ou email.";

/** Shown instead of the enrollment form when the «enrollments» module is disabled. */
export function EnrollmentsClosed() {
  return (
    <p role="status" className="border border-ink/10 bg-white p-6 text-ink/70">
      {ENROLLMENTS_CLOSED_MESSAGE}
    </p>
  );
}
