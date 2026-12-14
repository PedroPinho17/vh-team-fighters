/** Fixed categories of a modality: the public assistant groups the modalities it names by them. */
export const MODALITY_CATEGORIES = ["MARTIAL_ARTS", "FITNESS", "OTHER"] as const;

export type ModalityCategory = (typeof MODALITY_CATEGORIES)[number];

/** Portuguese labels (backoffice); the site translates them in UI_COPY. */
export const MODALITY_CATEGORY_LABELS: Record<ModalityCategory, string> = {
  MARTIAL_ARTS: "Artes marciais",
  FITNESS: "Fitness",
  OTHER: "Outras",
};

export function isModalityCategory(value: unknown): value is ModalityCategory {
  return typeof value === "string" && (MODALITY_CATEGORIES as readonly string[]).includes(value);
}
