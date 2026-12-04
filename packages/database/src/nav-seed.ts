/**
 * Default public navigation, mirroring PUBLIC_NAV_TREE in apps/web/src/lib/public-nav.ts.
 * Used by the NavItem migration (only when the table is empty) and by the API as the
 * fallback when the table is empty or unreadable.
 */
export type NavSeedRow = {
  id: string;
  key: string;
  parentId: string | null;
  href: string | null;
  label: string;
  sortOrder: number;
};

export const DEFAULT_NAV_SEED: readonly NavSeedRow[] = [
  { id: "nav_home", key: "home", parentId: null, href: "/", label: "Início", sortOrder: 0 },
  { id: "nav_club", key: "club", parentId: null, href: null, label: "O Clube", sortOrder: 1 },
  {
    id: "nav_history",
    key: "history",
    parentId: "nav_club",
    href: "/historia",
    label: "História",
    sortOrder: 0,
  },
  {
    id: "nav_coaches",
    key: "coaches",
    parentId: "nav_club",
    href: "/coaches",
    label: "Coaches",
    sortOrder: 1,
  },
  {
    id: "nav_fighters",
    key: "fighters",
    parentId: "nav_club",
    href: "/lutadores",
    label: "Lutadores",
    sortOrder: 2,
  },
  {
    id: "nav_sponsors",
    key: "sponsors",
    parentId: "nav_club",
    href: "/patrocinadores",
    label: "Patrocinadores",
    sortOrder: 3,
  },
  {
    id: "nav_modalities",
    key: "modalities",
    parentId: null,
    href: "/modalidades",
    label: "Modalidades",
    sortOrder: 2,
  },
  {
    id: "nav_schedule",
    key: "schedule",
    parentId: null,
    href: "/horarios",
    label: "Horários",
    sortOrder: 3,
  },
  {
    id: "nav_novidades",
    key: "news_group",
    parentId: null,
    href: null,
    label: "Novidades",
    sortOrder: 4,
  },
  {
    id: "nav_news",
    key: "news",
    parentId: "nav_novidades",
    href: "/noticias",
    label: "Notícias",
    sortOrder: 0,
  },
  {
    id: "nav_events",
    key: "events",
    parentId: "nav_novidades",
    href: "/eventos",
    label: "Eventos",
    sortOrder: 1,
  },
  {
    id: "nav_gallery",
    key: "gallery",
    parentId: "nav_novidades",
    href: "/galeria",
    label: "Galeria",
    sortOrder: 2,
  },
  {
    id: "nav_association",
    key: "association",
    parentId: null,
    href: "/associacao",
    label: "Associação",
    sortOrder: 5,
  },
  {
    id: "nav_contact",
    key: "contact",
    parentId: null,
    href: "/contactos",
    label: "Contactos",
    sortOrder: 6,
  },
];
