/** Pure helpers for password fields (login, change, reset). pt-PT copy. */

export const PASSWORD_MIN_LENGTH = 12;

export const PASSWORD_GENERIC_RESET_MESSAGE =
  "Se existir uma conta com este email, enviámos instruções para repor a palavra-passe.";

export const PASSWORD_TOKEN_INVALID_MESSAGE =
  "Esta ligação de reposição é inválida ou já expirou. Pede uma nova.";

export type PasswordStrength = "fraca" | "razoável" | "forte";

export type PasswordFieldErrors = {
  current?: string;
  next?: string;
  confirm?: string;
  form?: string;
};

/** Live rules for change/reset password forms. */
export function validatePasswordChange(input: {
  current?: string;
  next: string;
  confirm: string;
  requireCurrent?: boolean;
}): PasswordFieldErrors {
  const errors: PasswordFieldErrors = {};
  const { next, confirm } = input;
  const requireCurrent = input.requireCurrent !== false;

  if (requireCurrent) {
    const current = input.current ?? "";
    if (!current) errors.current = "Indica a palavra-passe atual.";
  }

  if (!next) {
    errors.next = "Indica a nova palavra-passe.";
  } else if (next.length < PASSWORD_MIN_LENGTH) {
    errors.next = `A nova palavra-passe deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  } else if (requireCurrent && input.current && next === input.current) {
    errors.next = "A nova palavra-passe não pode ser igual à palavra-passe atual.";
  }

  if (!confirm) {
    errors.confirm = "Confirma a nova palavra-passe.";
  } else if (next && confirm !== next) {
    errors.confirm = "As palavras-passe novas não coincidem.";
  }

  return errors;
}

export function passwordChangeErrorMessage(errors: PasswordFieldErrors): string | null {
  return errors.current ?? errors.next ?? errors.confirm ?? errors.form ?? null;
}

/** Rough strength hint for the UI (not a security guarantee). */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length < PASSWORD_MIN_LENGTH) return "fraca";
  let score = 0;
  if (password.length >= 16) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score >= 3) return "forte";
  if (score >= 2) return "razoável";
  return "fraca";
}

export function passwordStrengthLabel(strength: PasswordStrength): string {
  switch (strength) {
    case "forte":
      return "Força: forte";
    case "razoável":
      return "Força: razoável";
    default:
      return "Força: fraca";
  }
}

export function passwordsMatch(next: string, confirm: string): boolean {
  return next.length > 0 && confirm.length > 0 && next === confirm;
}
