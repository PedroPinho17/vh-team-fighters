import { authClient } from "@/lib/auth-client";

type AuthPasswordClient = {
  requestPasswordReset: (body: {
    email: string;
    redirectTo?: string;
  }) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;
  resetPassword: (body: {
    newPassword: string;
    token: string;
  }) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;
};

const client = authClient as unknown as AuthPasswordClient;

/** Better Auth request-password-reset (generic response; never reveals email existence). */
export function requestPasswordReset(email: string, redirectTo: string) {
  return client.requestPasswordReset({ email, redirectTo });
}

/** Better Auth reset-password with token from the email link. */
export function resetPasswordWithToken(newPassword: string, token: string) {
  return client.resetPassword({ newPassword, token });
}
