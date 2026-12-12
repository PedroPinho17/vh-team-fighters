#!/usr/bin/env node
// CI smoke helper: prints the current 6-digit TOTP code (RFC 6238, SHA-1, 30 s)
// for an otpauth:// URI read from the file given as the first argument.
// Only for the throwaway CI admin; never point it at a real account's secret.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(input) {
  const clean = input.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = "";
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error("invalid base32");
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totp(secretBase32, nowMs = Date.now(), period = 30, digits = 6) {
  const counter = Math.floor(nowMs / 1000 / period);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secretBase32)).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return String(bin).padStart(digits, "0");
}

const file = process.argv[2];
if (!file) {
  console.error("usage: smoke-totp.mjs <file with otpauth URI>");
  process.exit(2);
}
const secret = new URL(readFileSync(file, "utf8").trim()).searchParams.get("secret");
if (!secret) {
  console.error("no secret in the otpauth URI");
  process.exit(2);
}
console.log(totp(secret));
