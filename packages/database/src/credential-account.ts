/** Better Auth provider id for email/password accounts. */
export const CREDENTIAL_PROVIDER_ID = "credential";

/**
 * Fields for a Better Auth email/password account row.
 * Better Auth ≥1.7 requires `accountId === userId` for credential accounts
 * (sign-in, change and reset password all look it up that way).
 */
export function credentialAccountFields(userId: string, passwordHash: string) {
  return {
    userId,
    accountId: userId,
    providerId: CREDENTIAL_PROVIDER_ID,
    password: passwordHash,
  };
}
