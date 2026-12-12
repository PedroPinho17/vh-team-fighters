import { APIError } from "better-auth/api";
import { requiresSecondFactor } from "@vh/shared";

export const TWO_FACTOR_MANDATORY_MESSAGE =
  "O segundo fator é obrigatório para este perfil e não pode ser desligado. Se perdeste o acesso, pede a um Super Administrador para o repor.";

/** Better Auth `/two-factor/disable`: refused for roles that must keep a second factor. */
export function assertTwoFactorMayBeDisabled(role: unknown): void {
  if (requiresSecondFactor(role)) {
    throw new APIError("FORBIDDEN", { message: TWO_FACTOR_MANDATORY_MESSAGE });
  }
}
