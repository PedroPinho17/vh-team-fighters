import { randomBytes } from "node:crypto";
import { authEmailPassword } from "../auth/auth.config";

/** 32 symbols (no 0/O/1/I/L ambiguity) → `byte & 31` has no modulo bias. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789_";
const GROUP = 4;

/**
 * Random temporary password (crypto.randomBytes), at least `minPasswordLength` (12) long,
 * written in groups of four (e.g. `K7QM-X2PD-9TRB-HW4N`). The user must change it on first login.
 */
export function generateTemporaryPassword(
  length = 16,
  bytes: (size: number) => Buffer = randomBytes,
): string {
  const size = Math.max(length, authEmailPassword.minPasswordLength);
  const raw = bytes(size);
  const chars: string[] = [];
  for (let i = 0; i < size; i += 1) {
    chars.push(ALPHABET[raw[i]! & 31]!);
  }
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += GROUP) {
    groups.push(chars.slice(i, i + GROUP).join(""));
  }
  return groups.join("-");
}
