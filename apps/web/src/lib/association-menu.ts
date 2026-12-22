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

/** Category slugs as the API makes them: lowercase words joined by single hyphens. */
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isMenuSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && SLUG_RE.test(value);
}

/** «/associacao/ementa» or «/associacao/ementa/bebidas»; an invalid slug gives the full menu. */
export function menuCategoryPath(slug?: string | null): string {
  return isMenuSlug(slug) ? `${MENU_PATH}/${slug}` : MENU_PATH;
}

/** Full address of the public menu (or of one category), for the table QR code. */
export function menuPublicUrl(origin: string, slug?: string | null): string {
  return `${origin.replace(/\/+$/, "")}${menuCategoryPath(slug)}`;
}

/** «ementa-qr.svg» or «ementa-qr-bebidas.svg». */
export function menuQrFileName(slug?: string | null): string {
  return isMenuSlug(slug) ? `ementa-qr-${slug}.svg` : "ementa-qr.svg";
}

/** Categories a guest can open: those with at least one dish. */
export function visibleMenuCategories(categories: readonly PublicMenuCategory[]): PublicMenuCategory[] {
  return categories.filter((c) => c.items.length > 0);
}

/** The category with `slug`, else the first one; null when there are none. */
export function pickMenuCategory(
  categories: readonly PublicMenuCategory[],
  slug?: string | null,
): PublicMenuCategory | null {
  return categories.find((c) => c.slug === slug) ?? categories[0] ?? null;
}

/** Categories before and after `slug`, for the «turn the page» bar. */
export function menuNeighbours(
  categories: readonly PublicMenuCategory[],
  slug: string,
): { previous: PublicMenuCategory | null; next: PublicMenuCategory | null } {
  const at = categories.findIndex((c) => c.slug === slug);
  if (at < 0) return { previous: null, next: null };
  return { previous: categories[at - 1] ?? null, next: categories[at + 1] ?? null };
}

/** Category slug from a menu address: «/associacao/ementa/bebidas» → «bebidas». */
export function menuSlugFromPath(pathname: string): string | null {
  const rest = pathname.replace(/\/+$/, "");
  if (!rest.startsWith(`${MENU_PATH}/`)) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(rest.slice(MENU_PATH.length + 1));
  } catch {
    return null;
  }
  return isMenuSlug(slug) ? slug : null;
}

export type MenuPrintFormat = "a4" | "a5" | "a6" | "a7" | "a4-4xa6" | "a4-8xa7";

export type MenuPrintFormatSpec = {
  key: MenuPrintFormat;
  /** Option text in the size picker. */
  label: string;
  /** What it is for. */
  use: string;
  /** Text of the print button. */
  printLabel: string;
  /** One card, in mm. */
  card: { width: number; height: number };
  /** Printed page, in mm. */
  page: { width: number; height: number };
  /** CSS `@page` size. */
  pageSize: string;
  /** Cards on the sheet: columns × rows (1 × 1 for a single card). */
  grid: { cols: number; rows: number };
};

const A4 = { width: 210, height: 297 };
const A5 = { width: 148, height: 210 };
const A6 = { width: 105, height: 148 };
const A7 = { width: 74, height: 105 };
const ONE = { cols: 1, rows: 1 };

/**
 * Print sizes of the table card. Eight portrait A7 cards only fit an A4 sheet laid on its
 * side (4 × 74 mm by 2 × 105 mm), so that sheet prints in landscape.
 */
export const MENU_PRINT_FORMATS: readonly MenuPrintFormatSpec[] = [
  { key: "a4", label: "A4 (210 × 297 mm)", use: "Cartaz de parede ou da entrada", printLabel: "Imprimir em A4", card: A4, page: A4, pageSize: "A4", grid: ONE },
  { key: "a5", label: "A5 (148 × 210 mm)", use: "Balcão ou cavalete", printLabel: "Imprimir em A5", card: A5, page: A5, pageSize: "A5", grid: ONE },
  { key: "a6", label: "A6 (105 × 148 mm)", use: "Cartão de mesa", printLabel: "Imprimir em A6", card: A6, page: A6, pageSize: "A6", grid: ONE },
  { key: "a7", label: "A7 (74 × 105 mm)", use: "Mini cartão de mesa", printLabel: "Imprimir em A7", card: A7, page: A7, pageSize: "A7", grid: ONE },
  {
    key: "a4-4xa6",
    label: "Folha A4 · 4× A6 para recortar",
    use: "Quatro cartões de mesa",
    printLabel: "Imprimir folha A4 (4× A6)",
    card: A6,
    page: A4,
    pageSize: "A4",
    grid: { cols: 2, rows: 2 },
  },
  {
    key: "a4-8xa7",
    label: "Folha A4 · 8× A7 para recortar",
    use: "Oito mini cartões, folha deitada",
    printLabel: "Imprimir folha A4 (8× A7)",
    card: A7,
    page: { width: A4.height, height: A4.width },
    pageSize: "A4 landscape",
    grid: { cols: 4, rows: 2 },
  },
];

export const DEFAULT_MENU_PRINT_FORMAT: MenuPrintFormat = "a6";

/** The spec of `key`, falling back to A6. */
export function menuPrintFormat(key: unknown): MenuPrintFormatSpec {
  return (
    MENU_PRINT_FORMATS.find((f) => f.key === key) ??
    MENU_PRINT_FORMATS.find((f) => f.key === DEFAULT_MENU_PRINT_FORMAT)!
  );
}

/** Size of the card relative to the A6 design (A4 → 2, A7 → about 0.7). */
export function menuCardScale(format: MenuPrintFormatSpec): number {
  return format.card.width / A6.width;
}

/** Number of cards printed on one sheet. */
export function menuCardCount(format: MenuPrintFormatSpec): number {
  return format.grid.cols * format.grid.rows;
}

/** Print rules: only the print copy, on the chosen page size with no margins, colours kept. */
export function menuPrintCss(format: MenuPrintFormatSpec): string {
  return `
.vh-menu-print-root { display: none; }
@media print {
  @page { size: ${format.pageSize}; margin: 0; }
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
  body > *:not(.vh-menu-print-root) { display: none !important; }
  .vh-menu-print-root { display: block !important; }
  .vh-menu-print-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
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
