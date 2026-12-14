import { BadRequestException } from "@nestjs/common";
import { PublicationConsentRole } from "@vh/database";

export const PERSON_CONSENT_BY_REQUIRED =
  "Indica quem deu a autorização de publicação (a própria pessoa ou o encarregado de educação).";

export type PersonConsentState = {
  publicationConsent: boolean;
  publicationConsentAt: Date | null;
  publicationConsentBy: string | null;
  publicationConsentRole: PublicationConsentRole | null;
};

/**
 * Consent columns after a create / update. Granting a new consent records the date and who
 * gave it: the typed author, or else the person (`name`, role SELF); withdrawing clears them. A profile that already had consent keeps its
 * date; legacy rows (consent from before the author was recorded) stay valid until edited.
 */
export function nextPersonConsent(
  previous: PersonConsentState | null,
  input: {
    publicationConsent: boolean;
    by?: string | null;
    role?: string | null;
    /** The person's own name: the author when none is typed. */
    name?: string | null;
  },
  now: Date = new Date(),
): PersonConsentState {
  if (!input.publicationConsent) {
    return {
      publicationConsent: false,
      publicationConsentAt: null,
      publicationConsentBy: null,
      publicationConsentRole: null,
    };
  }
  const role =
    input.role === PublicationConsentRole.GUARDIAN
      ? PublicationConsentRole.GUARDIAN
      : input.role === PublicationConsentRole.SELF
        ? PublicationConsentRole.SELF
        : (previous?.publicationConsentRole ?? PublicationConsentRole.SELF);
  const typed = input.by === undefined ? undefined : (input.by ?? "").trim();
  const wasGranted = previous?.publicationConsent === true && previous.publicationConsentAt != null;
  if (!wasGranted) {
    const by = typed || (input.name ?? "").trim();
    if (!by) throw new BadRequestException(PERSON_CONSENT_BY_REQUIRED);
    return {
      publicationConsent: true,
      publicationConsentAt: now,
      publicationConsentBy: by,
      publicationConsentRole: typed ? role : PublicationConsentRole.SELF,
    };
  }
  if (typed === "" && previous.publicationConsentBy) {
    throw new BadRequestException(PERSON_CONSENT_BY_REQUIRED);
  }
  const by = typed || previous.publicationConsentBy;
  return {
    publicationConsent: true,
    publicationConsentAt: previous.publicationConsentAt,
    publicationConsentBy: by,
    publicationConsentRole: by ? role : previous.publicationConsentRole,
  };
}
