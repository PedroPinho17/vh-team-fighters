import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const SETTINGS_ENCRYPTION_KEY_INVALID =
  "A chave SETTINGS_ENCRYPTION_KEY é inválida. Tem de ser 32 bytes em base64 (gere com openssl ou node).";

export const SETTINGS_ENCRYPTION_KEY_MISSING =
  "Falta a chave SETTINGS_ENCRYPTION_KEY no ambiente. Sem ela não é possível guardar a palavra-passe SMTP.";

export type EncryptedSecret = {
  ciphertext: string;
  iv: string;
  authTag: string;
};

/** Decode SETTINGS_ENCRYPTION_KEY (base64 → exactly 32 bytes) or null if empty. */
export function readSettingsEncryptionKey(
  raw: string | undefined = process.env.SETTINGS_ENCRYPTION_KEY,
): Buffer | null {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return null;
  let key: Buffer;
  try {
    key = Buffer.from(trimmed, "base64");
  } catch {
    throw new Error(SETTINGS_ENCRYPTION_KEY_INVALID);
  }
  if (key.length !== 32) {
    throw new Error(SETTINGS_ENCRYPTION_KEY_INVALID);
  }
  return key;
}

/** Require a valid key; throws a pt-PT error if missing or invalid. */
export function requireSettingsEncryptionKey(
  raw: string | undefined = process.env.SETTINGS_ENCRYPTION_KEY,
): Buffer {
  const key = readSettingsEncryptionKey(raw);
  if (!key) throw new Error(SETTINGS_ENCRYPTION_KEY_MISSING);
  return key;
}

/** AES-256-GCM encrypt → base64 ciphertext, iv (12 bytes), auth tag (16 bytes). */
export function encryptSecret(plain: string, key: Buffer): EncryptedSecret {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: enc.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

/**
 * Decrypt AES-256-GCM payload. Throws on tamper / wrong key
 * (caller must catch and fall back without leaking secrets).
 */
export function decryptSecret(parts: EncryptedSecret, key: Buffer): string {
  const iv = Buffer.from(parts.iv, "base64");
  const authTag = Buffer.from(parts.authTag, "base64");
  const ciphertext = Buffer.from(parts.ciphertext, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
