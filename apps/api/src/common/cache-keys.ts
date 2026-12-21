/** Public cache keys shared between services that invalidate each other's data. */
export const PUBLIC_HOME_CACHE_KEY = "public:home";
export const PUBLIC_SITE_CONTENT_CACHE_KEY = "public:site-content";
export const PUBLIC_ASSOCIACAO_CACHE_KEY = "public:associacao";
/** Digital menu of the association bar (/associacao/ementa). */
export const PUBLIC_ASSOCIACAO_EMENTA_CACHE_KEY = "public:associacao:ementa";
export const PUBLIC_HISTORY_CACHE_KEY = "public:history";
export const PUBLIC_NAV_CACHE_KEY = "public:nav";
export const PUBLIC_CUSTOM_PAGES_CACHE_KEY = "public:custom-pages";
export const PUBLIC_GRADUATIONS_CACHE_KEY = "public:graduations";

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
