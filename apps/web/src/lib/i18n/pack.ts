import type { PublicLocale } from "../locale";

/** One string per public language. */
export type Pack = Record<PublicLocale, string>;

export function pack(pt: string, en: string, es: string, fr: string): Pack {
  return { pt, en, es, fr };
}

/** The dictionary with every pt/en/es/fr pack replaced by one string. */
export type Localized<T> = T extends Pack
  ? string
  : T extends readonly (infer U)[]
    ? Localized<U>[]
    : { [K in keyof T]: Localized<T[K]> };

export function isPack(value: unknown): value is Pack {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Partial<Pack>;
  return (
    typeof row.pt === "string" &&
    typeof row.en === "string" &&
    typeof row.es === "string" &&
    typeof row.fr === "string"
  );
}

export function mapTree(node: unknown, locale: PublicLocale): unknown {
  if (isPack(node)) return node[locale];
  if (Array.isArray(node)) return node.map((item) => mapTree(item, locale));
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [key, mapTree(value, locale)]),
    );
  }
  return node;
}

/**
 * One part of the dictionary in one language. Client components import only the area they
 * show (lib/i18n/<area>.ts) and localize it here, so the browser does not get every text.
 */
export function localize<T>(tree: T, locale: PublicLocale): Localized<T> {
  return mapTree(tree, locale) as Localized<T>;
}
