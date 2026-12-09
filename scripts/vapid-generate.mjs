/**
 * pnpm vapid:generate — prints a new VAPID key pair for Web Push («Notificações no
 * dispositivo»). Nothing is written to disk: copy the three lines into .env (never commit
 * them). Changing the keys later makes every existing device subscription stop working;
 * users just turn the toggle on again.
 *
 * No shebang: Vitest inlines this module via `new Script()` when the push suite imports it,
 * and a leading `#!/usr/bin/env node` is a SyntaxError there. Invoke with `node …` / pnpm.
 */
import { createECDH } from "node:crypto";
import { pathToFileURL } from "node:url";

/** P-256 key pair in the format Web Push expects (base64url, uncompressed public point). */
export function generateVapidKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  let priv = ecdh.getPrivateKey();
  if (priv.length < 32) priv = Buffer.concat([Buffer.alloc(32 - priv.length), priv]);
  return {
    publicKey: ecdh.getPublicKey(null, "uncompressed").toString("base64url"),
    privateKey: priv.toString("base64url"),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { publicKey, privateKey } = generateVapidKeys();
  console.log("# Novas chaves VAPID (Web Push). Copiar para o .env — nunca para o Git.");
  console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
  console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
  console.log("VAPID_SUBJECT=mailto:geral@vhteamfighters.pt");
  console.log("# VAPID_SUBJECT: um email de contacto (mailto:) ou o https:// do site.");
}
