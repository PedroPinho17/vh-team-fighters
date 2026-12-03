import { cookies } from "next/headers";
import { LOCALE_COOKIE, parseLocale, type PublicLocale } from "./locale";

/** Locale for Server Components. Invalid cookies fall back to Portuguese. */
export async function getRequestLocale(): Promise<PublicLocale> {
  try {
    const jar = await cookies();
    return parseLocale(jar.get(LOCALE_COOKIE)?.value);
  } catch {
    return "pt";
  }
}
