/** Next.js Data Cache tags for public site fetches (invalidated after admin saves). */
export const SITE_HOME_TAG = "site-home";
export const SITE_SETTINGS_TAG = "site-settings";

export const SITE_CACHE_TAGS = [SITE_HOME_TAG, SITE_SETTINGS_TAG] as const;

export type SiteCacheTag = (typeof SITE_CACHE_TAGS)[number];
