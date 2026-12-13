import { MemberStatus } from "@vh/database";

/**
 * `Member.leftAt` after a status change: cleared when the athlete is active, kept while it
 * stays out (PAUSED ↔ LEFT is the same exit), and set to `today` (Lisbon) on a new exit.
 */
export function nextLeftAt(
  previous: { status: MemberStatus; leftAt: string | null } | null,
  nextStatus: MemberStatus,
  today: string,
): string | null {
  if (nextStatus === MemberStatus.ACTIVE) return null;
  if (previous && previous.status !== MemberStatus.ACTIVE && previous.leftAt) return previous.leftAt;
  return today;
}
