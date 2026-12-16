import { publicGet } from "@/lib/api";
import { publicSponsorFields } from "@/lib/sponsors-public";
import { resolveSiteLimit, type SiteLimitKey } from "@vh/shared";

export type NavLink = { href: string; label: string };

export type SiteSettings = {
  id: string;
  clubName: string;
  /** Crest wordmark line 1 (default «VH TEAM»). */
  headerBrandLine1?: string | null;
  /** Crest wordmark line 2 (default «FIGHTERS»; empty = single line). */
  headerBrandLine2?: string | null;
  footerSlogan?: string | null;
  defaultSeoTitle?: string | null;
  defaultSeoDescription?: string | null;
  navigationLinks: NavLink[];
  associationHours?: string | null;
  associationAddress?: string | null;
  /** Media key under `branding/` for the association logo. */
  associationLogoKey?: string | null;
  associationLatitude?: number | null;
  associationLongitude?: number | null;
  associationInstagram?: string | null;
  associationWhatsapp?: string | null;
  /** Club founding year (from SiteSettings; never translated). */
  historyFoundedYear?: number | null;
  /** Founder / head coach name — legacy fallback when founder is null. */
  historyFounderName?: string | null;
  /** Resolved founder coach (published); preferred for badges and photos. */
  founder?: { id: string; name: string; photoKey?: string | null } | null;
  /** World-titles KPI on /lutadores (null = hide second stat). */
  fightersWorldTitlesCount?: number | null;
  /** World-titles KPI label (empty = UI fallback «títulos mundiais»). */
  fightersWorldTitlesLabel?: string | null;
  /** Days before an association event to show the top bar (0 = off; default 7). */
  associationBarDaysBefore?: number | null;
  /** Days ahead to show schedule change notices (default 14). */
  scheduleNoticeDaysAhead?: number | null;
  /** Homepage list sizes (default 3). */
  homeNewsCount?: number | null;
  homeEventsCount?: number | null;
  /** Most featured modalities / coaches / fighters on the homepage (default 3). */
  homeFeaturedMax?: number | null;
  /** Most sponsors in the footer (0 = hide; default 8). */
  footerSponsorsMax?: number | null;
  /** PWA short name (empty = «VHTF»). */
  appShortName?: string | null;
};

/** Backoffice view of the settings (GET/PUT /api/admin/site-settings). Never public. */
export type AdminSiteSettings = SiteSettings & {
  /** Inbox for enrollment emails (Definições › Notificações). */
  enrollmentNotifyEmail?: string | null;
  /** False when no email (setting, server or Contactos) receives enrollment requests. */
  enrollmentNotifyReady?: boolean;
};

/** A stored site limit, or its default when missing / out of range. */
export function siteLimit(settings: SiteSettings | null | undefined, key: SiteLimitKey): number {
  return resolveSiteLimit(key, settings?.[key]);
}

export type PageContent = {
  id: string;
  key: string;
  title: string;
  intro?: string | null;
  bodyMarkdown?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
};

export type Modality = {
  id: string;
  slug: string;
  name: string;
  shortDescription?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  order: number;
  published: boolean;
  /** «Mostrar na página inicial» (at most 3, by order). */
  featuredOnHome?: boolean;
  /** Fixed category (MODALITY_CATEGORIES); null = none. */
  category?: string | null;
};

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
  category?: string | null;
  order: number;
  published: boolean;
};

export type SiteContentBundle = {
  settings: SiteSettings | null;
  pages: Record<string, PageContent>;
  modalities: Modality[];
  faq: FaqItem[];
};

export const DEFAULT_NAV_LINKS: NavLink[] = [
  { href: "/", label: "Início" },
  { href: "/lutadores", label: "Lutadores" },
  { href: "/coaches", label: "Coaches" },
  { href: "/horarios", label: "Horários" },
  { href: "/eventos", label: "Eventos" },
  { href: "/noticias", label: "Notícias" },
  { href: "/galeria", label: "Galeria" },
  { href: "/associacao", label: "Associação" },
  { href: "/patrocinadores", label: "Patrocinadores" },
  { href: "/contactos", label: "Contactos" },
];

export const EMPTY_SITE_CONTENT: SiteContentBundle = {
  settings: null,
  pages: {},
  modalities: [],
  faq: [],
};

export async function getSiteContent(): Promise<SiteContentBundle> {
  const remote = await publicGet<SiteContentBundle>("/api/public/site-content").catch(() => null);
  if (!remote) return EMPTY_SITE_CONTENT;
  return {
    settings: remote.settings ?? null,
    pages: remote.pages ?? {},
    modalities: remote.modalities ?? [],
    faq: remote.faq ?? [],
  };
}

export function pageOf(bundle: SiteContentBundle, key: string): PageContent | null {
  return bundle.pages[key] ?? null;
}

export type PublicSponsor = {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl?: string | null;
  tier: "OURO" | "PRATA" | "BRONZE";
  order: number;
};

export async function getPublicSponsors(): Promise<PublicSponsor[]> {
  // Only the public fields, even if the API ever sent more (amounts, internal notes).
  return publicGet<PublicSponsor[]>("/api/public/sponsors")
    .then((rows) => (Array.isArray(rows) ? rows.map(publicSponsorFields) : []))
    .catch(() => []);
}

export type AssociationInfo = {
  hours?: string | null;
  address?: string | null;
  instagram?: string | null;
  whatsapp?: string | null;
  clubName?: string | null;
  /** Association logo media key (`branding/…`). */
  logoKey?: string | null;
};

export type AssociationPost = {
  id: string;
  title: string;
  category: string | null;
  eventDate?: string | null;
  eventTimeLabel?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  whatsappReservationEnabled: boolean;
  published: boolean;
  order: number;
};

export type AssociacaoPayload = {
  association: AssociationInfo | null;
  posts: AssociationPost[];
};

export async function getPublicAssociacao(): Promise<AssociacaoPayload | null> {
  return publicGet<AssociacaoPayload>("/api/public/associacao").catch(() => null);
}

/** Digits-only WhatsApp number for wa.me links. */
export function whatsappDigits(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

export function whatsappReserveUrl(
  phone: string | null | undefined,
  postTitle: string,
  greeting = "Olá! Gostaria de reservar / confirmar presença em:",
): string | null {
  const digits = whatsappDigits(phone);
  if (!digits) return null;
  const text = `${greeting} ${postTitle}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const SPONSOR_TIER_LABEL: Record<PublicSponsor["tier"], string> = {
  OURO: "Ouro",
  PRATA: "Prata",
  BRONZE: "Bronze",
};

/** @deprecated Use associationCategoryAdminLabel from association-public. */
export const ASSOCIATION_CATEGORY_LABEL: Record<string, string> = {
  NOITE_TEMATICA: "Noite temática",
  EMENTA: "Ementa",
  ATIVIDADE: "Atividade",
};
