import { formatCentsAsEuros } from "@vh/shared";

/** Public payload of GET /api/public/associacao/ementa. */
export type PublicMenuItem = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  imageUrl: string | null;
  available: boolean;
  featured: boolean;
};

export type PublicMenuCategory = {
  id: string;
  name: string;
  subtitle: string | null;
  slug: string;
  compact: boolean;
  items: PublicMenuItem[];
};

export type PublicMenu = {
  clubName: string | null;
  associationLogoKey: string | null;
  updatedAt: string | null;
  categories: PublicMenuCategory[];
};

/** Rows of GET /api/admin/associacao/ementa. */
export type AdminMenuCategory = {
  id: string;
  name: string;
  subtitle: string | null;
  slug: string;
  compact: boolean;
  sortOrder: number;
};

export type AdminMenuItem = {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  priceCents: number;
  imageUrl: string | null;
  available: boolean;
  featured: boolean;
  sortOrder: number;
};

export type AdminMenu = { categories: AdminMenuCategory[]; items: AdminMenuItem[] };

export const MENU_PATH = "/associacao/ementa";

/** localStorage key of the public menu's paper colour (dark or light). */
export const MENU_THEME_STORAGE_KEY = "vh-ementa-tema";

export type MenuTheme = "dark" | "light";

export function parseMenuTheme(value: unknown): MenuTheme | null {
  return value === "dark" || value === "light" ? value : null;
}

/** 1150 → «11,50 €». */
export function formatMenuPrice(cents: number): string {
  return `${formatCentsAsEuros(cents, "pt")} €`;
}

const LISBON = "Europe/Lisbon";

function lisbonParts(date: Date) {
  const parts = new Intl.DateTimeFormat("pt-PT", {
    timeZone: LISBON,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
    hour: String(Number(get("hour"))),
    minute: get("minute"),
  };
}

/**
 * «Atualizada hoje, às 11h40», «Atualizada ontem, às 9h05» or «Atualizada a 12 de dezembro,
 * às 18h00», in Lisbon time. Null when there is no date.
 */
export function formatMenuUpdated(iso: string | null | undefined, now: Date = new Date()): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const at = lisbonParts(date);
  const time = `às ${at.hour}h${at.minute}`;
  if (at.ymd === lisbonParts(now).ymd) return `Atualizada hoje, ${time}`;
  if (at.ymd === lisbonParts(new Date(now.getTime() - 86_400_000)).ymd) return `Atualizada ontem, ${time}`;
  const sameYear = at.ymd.slice(0, 4) === lisbonParts(now).ymd.slice(0, 4);
  const day = new Intl.DateTimeFormat("pt-PT", {
    timeZone: LISBON,
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
  return `Atualizada a ${day}, ${time}`;
}

/** Two letters for a dish without a photo: «Prego em prato» → «PP». */
export function menuInitials(name: string): string {
  const words = name.split(/\s+/).filter((w) => w.length > 2);
  const letters = (words.length ? words : name.split(/\s+/).filter(Boolean)).slice(0, 2).map((w) => w[0]);
  return letters.join("").toUpperCase();
}

/** Moves `id` one place up (-1) or down (+1); the same list when it cannot move. */
export function moveId(ids: readonly string[], id: string, direction: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Full address of the public menu, for the table QR code. */
export function menuPublicUrl(origin: string): string {
  return `${origin.replace(/\/+$/, "")}${MENU_PATH}`;
}

/** «https://site.pt/associacao/ementa» → «site.pt/associacao/ementa» (printed under the QR). */
export function menuDisplayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/+$/, "");
}

/** Items in menu order: category order first, then the dish order inside it. */
export function sortMenuItems(items: AdminMenuItem[], categories: AdminMenuCategory[]): AdminMenuItem[] {
  const rank = new Map(categories.map((c, i) => [c.id, i]));
  return [...items].sort(
    (a, b) =>
      (rank.get(a.categoryId) ?? 0) - (rank.get(b.categoryId) ?? 0) || a.sortOrder - b.sortOrder,
  );
}
