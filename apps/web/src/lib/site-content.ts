import { publicGet } from "@/lib/api";
import { SITE_SETTINGS_TAG } from "@/lib/cache-tags";

export type NavLink = { href: string; label: string };

export type SiteSettings = {
  id: string;
  clubName: string;
  footerSlogan?: string | null;
  defaultSeoTitle?: string | null;
  defaultSeoDescription?: string | null;
  navigationLinks: NavLink[];
  associationHours?: string | null;
  associationAddress?: string | null;
  associationInstagram?: string | null;
  associationWhatsapp?: string | null;
};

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
  const remote = await publicGet<SiteContentBundle>("/api/public/site-content", {
    tags: [SITE_SETTINGS_TAG],
  }).catch(() => null);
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

export async function getPublicSponsors(revalidate = 60): Promise<PublicSponsor[]> {
  return publicGet<PublicSponsor[]>("/api/public/sponsors", revalidate).catch(() => []);
}

export type AssociationInfo = {
  hours?: string | null;
  address?: string | null;
  instagram?: string | null;
  whatsapp?: string | null;
  clubName?: string | null;
};

export type AssociationPost = {
  id: string;
  title: string;
  category: "NOITE_TEMATICA" | "EMENTA" | "ATIVIDADE";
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

export async function getPublicAssociacao(revalidate = 60): Promise<AssociacaoPayload | null> {
  return publicGet<AssociacaoPayload>("/api/public/associacao", revalidate).catch(() => null);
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
): string | null {
  const digits = whatsappDigits(phone);
  if (!digits) return null;
  const text = `Olá! Gostaria de reservar / confirmar presença em: ${postTitle}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const SPONSOR_TIER_LABEL: Record<PublicSponsor["tier"], string> = {
  OURO: "Ouro",
  PRATA: "Prata",
  BRONZE: "Bronze",
};

export const ASSOCIATION_CATEGORY_LABEL: Record<AssociationPost["category"], string> = {
  NOITE_TEMATICA: "Noite temática",
  EMENTA: "Ementa",
  ATIVIDADE: "Atividade",
};
