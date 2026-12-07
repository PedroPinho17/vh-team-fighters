import type { HomeSectionKey } from "@vh/shared";

export {
  DEFAULT_HOME_SECTION_ORDER,
  DEFAULT_HOME_SECTION_VISIBILITY,
  HOME_SECTION_KEYS,
  moveHomeSection,
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  type HomeSectionKey,
} from "@vh/shared";

/** A homepage section renders only when the admin left it visible AND it has content. */
export function shouldRenderHomeSection(
  visibility: Record<HomeSectionKey, boolean>,
  key: HomeSectionKey,
  hasContent: boolean,
): boolean {
  return visibility[key] === true && hasContent;
}

export const HOME_SECTION_LABELS_PT: Record<HomeSectionKey, string> = {
  club: "O clube",
  modalities: "Modalidades",
  schedule: "Horários",
  people: "Treinadores e lutadores",
  plans: "Preços",
  newsEvents: "Eventos e notícias",
  sponsors: "Patrocinadores",
  faq: "Perguntas frequentes",
  contact: "Contactos",
};
