import type { FindOptionsSelect, FindOptionsWhere } from "typeorm";
import type { Person } from "@vh/database";

/**
 * A coach / fighter profile is public only when it is published AND the person authorised
 * the publication (RGPD). The public endpoints and the menu rule («hide items whose page has
 * no content») both use this, so they always agree.
 */
export const PUBLIC_PERSON_WHERE = {
  published: true,
  publicationConsent: true,
} as const satisfies FindOptionsWhere<Person>;

/** Fields the public site needs; nothing internal (consent flag, timestamps) leaves the API. */
export const PUBLIC_PERSON_SELECT = {
  id: true,
  role: true,
  name: true,
  bio: true,
  photoKey: true,
  weightKg: true,
  titles: true,
  sortOrder: true,
  featuredOnHome: true,
  modalityId: true,
  cvPdfKey: true,
  yearsExperience: true,
  rank: true,
  foundedYear: true,
  championsSinceYear: true,
} as const satisfies FindOptionsSelect<Person>;
