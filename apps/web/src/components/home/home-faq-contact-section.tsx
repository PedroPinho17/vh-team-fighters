import { FaqAccordion } from "@/components/faq-accordion";
import { ClubMap } from "@/components/club-map";
import { HomeContactSection } from "@/components/home/home-contact-section";
import type { HomeContact } from "@/components/home/types";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { resolveGymMapCoordinates } from "@/lib/maps";
import type { FaqItem } from "@/lib/site-content";
import { getBrandConfig } from "@vh/shared";

type Props = {
  locale: PublicLocale;
  faq: FaqItem[];
  showFaq: boolean;
  showContact: boolean;
  contact: HomeContact | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  clubName?: string | null;
  logoUrl?: string | null;
};

/**
 * Left: FAQ + dark Leaflet map. Right: contactos card.
 * Mobile order: FAQ → map → contacts.
 */
export function HomeFaqContactSection({
  locale,
  faq,
  showFaq,
  showContact,
  contact,
  address,
  phone,
  email,
  clubName,
  logoUrl,
}: Props) {
  const copy = t(locale);
  if (!showFaq && !showContact) return null;

  const brand = clubName?.trim() || getBrandConfig().clubName;
  const crest = logoUrl?.trim() || "/logo.png";
  const gymCoords = resolveGymMapCoordinates({
    latitude: contact?.latitude,
    longitude: contact?.longitude,
    mapEmbedUrl: contact?.mapEmbedUrl,
    address,
  });
  const showMap = Boolean(gymCoords || address);

  return (
    <section className="border-b border-line bg-ink text-cream" data-testid="home-faq-contact">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-16 md:grid-cols-2 md:items-start md:gap-12 md:py-24">
        <div className="space-y-10">
          {showFaq ? (
            <div>
              <h2 className="font-display text-5xl tracking-wide">{copy.home.faqTitle}</h2>
              <p className="mt-3 text-muted">{copy.home.faqIntro}</p>
              <div className="mt-8">
                <FaqAccordion items={faq} tone="dark" />
              </div>
            </div>
          ) : null}
          {showMap ? (
            <ClubMap
              lat={gymCoords?.lat}
              lng={gymCoords?.lng}
              address={address}
              title={brand}
              logoUrl={crest}
              copy={{
                loadLabel: copy.home.loadMap,
                privacyHint: copy.home.mapPrivacy,
                howToGet: copy.howToGet,
                zoomInLabel: copy.home.mapZoomIn,
                zoomOutLabel: copy.home.mapZoomOut,
              }}
            />
          ) : null}
        </div>

        {showContact ? (
          <HomeContactSection
            locale={locale}
            contact={contact}
            address={address}
            phone={phone}
            email={email}
            embedded
            hideMap
          />
        ) : null}
      </div>
    </section>
  );
}
