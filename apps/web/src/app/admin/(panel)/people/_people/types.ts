import type { PersonCredential, PersonMilestone } from "@/lib/people-form";

export type PersonRole = "FIGHTER" | "COACH";

export type PersonModality = { id: string; name: string; slug: string };

export type Person = {
  id: string;
  role: PersonRole;
  name: string;
  bio: string;
  weightKg?: number | null;
  titles: string[];
  photoKey?: string | null;
  published: boolean;
  publicationConsent: boolean;
  publicationConsentAt?: string | null;
  publicationConsentBy?: string | null;
  publicationConsentRole?: "SELF" | "GUARDIAN" | null;
  featuredOnHome: boolean;
  modalityId?: string | null;
  primaryModalityId?: string | null;
  modalityIds?: string[];
  modalities?: PersonModality[];
  sortOrder?: number;
  yearsExperience?: number | null;
  rank?: string | null;
  foundedYear?: number | null;
  championsSinceYear?: number | null;
  cvPdfKey?: string | null;
  milestones?: PersonMilestone[];
  credentials?: PersonCredential[];
};
