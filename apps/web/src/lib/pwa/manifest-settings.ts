import { getSiteContent } from "@/lib/site-content";

/** Stored «Nome curto da app», or null when unset or the API is unreachable (manifest never breaks). */
export async function loadAppShortName(): Promise<string | null> {
  try {
    const content = await getSiteContent();
    return content.settings?.appShortName ?? null;
  } catch {
    return null;
  }
}
