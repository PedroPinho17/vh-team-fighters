/** Public cache keys shared between services that invalidate each other's data. */
export const PUBLIC_HOME_CACHE_KEY = "public:home";
export const PUBLIC_SITE_CONTENT_CACHE_KEY = "public:site-content";
export const PUBLIC_ASSOCIACAO_CACHE_KEY = "public:associacao";

/** Media folders whose uploads affect homepage branding (logo / favicon / hero). */
export const HOME_BRANDING_MEDIA_FOLDERS = new Set(["branding", "home"]);

/** Prefix for flag-scoped public chat context snapshots (`public-chat:context:${flagKey}`). */
export const PUBLIC_CHAT_CONTEXT_CACHE_PREFIX = "public-chat:context:";

export type PublicChatContextFlags = {
  association: boolean;
  sponsors: boolean;
  faq: boolean;
  payments: boolean;
};

/** Deterministic fingerprint: association|sponsors|faq|payments as 0/1 bits. */
export function publicChatFlagFingerprint(flags: PublicChatContextFlags): string {
  return [
    flags.association ? "1" : "0",
    flags.sponsors ? "1" : "0",
    flags.faq ? "1" : "0",
    flags.payments ? "1" : "0",
  ].join("");
}

export function publicChatContextCacheKey(flags: PublicChatContextFlags | string): string {
  const flagKey = typeof flags === "string" ? flags : publicChatFlagFingerprint(flags);
  return `${PUBLIC_CHAT_CONTEXT_CACHE_PREFIX}${flagKey}`;
}

/** All 16 flag combinations — used by ModulesService.invalidateCache(). */
export function allPublicChatContextCacheKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    keys.push(publicChatContextCacheKey(i.toString(2).padStart(4, "0")));
  }
  return keys;
}
