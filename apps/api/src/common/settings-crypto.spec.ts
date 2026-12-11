import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  readSettingsEncryptionKey,
  requireSettingsEncryptionKey,
  SETTINGS_ENCRYPTION_KEY_INVALID,
  SETTINGS_ENCRYPTION_KEY_MISSING,
} from "./settings-crypto";

describe("settings-crypto", () => {
  const keyB64 = Buffer.alloc(32, 7).toString("base64");

  it("accepts a 32-byte base64 key and rejects wrong lengths", () => {
    expect(readSettingsEncryptionKey("")).toBeNull();
    expect(readSettingsEncryptionKey(undefined)).toBeNull();
    expect(readSettingsEncryptionKey(keyB64)?.length).toBe(32);
    expect(() => readSettingsEncryptionKey(Buffer.alloc(16).toString("base64"))).toThrow(
      SETTINGS_ENCRYPTION_KEY_INVALID,
    );
    expect(() => requireSettingsEncryptionKey("")).toThrow(SETTINGS_ENCRYPTION_KEY_MISSING);
  });

  it("round-trips a secret", () => {
    const key = readSettingsEncryptionKey(keyB64)!;
    const enc = encryptSecret("segredo-smtp", key);
    expect(enc.ciphertext).toBeTruthy();
    expect(enc.iv).toBeTruthy();
    expect(enc.authTag).toBeTruthy();
    expect(decryptSecret(enc, key)).toBe("segredo-smtp");
  });

  it("detects tampering / wrong key", () => {
    const key = readSettingsEncryptionKey(keyB64)!;
    const enc = encryptSecret("segredo", key);
    const other = Buffer.alloc(32, 9);
    expect(() => decryptSecret(enc, other)).toThrow();
    expect(() =>
      decryptSecret({ ...enc, ciphertext: Buffer.from("xxxx").toString("base64") }, key),
    ).toThrow();
  });
});
