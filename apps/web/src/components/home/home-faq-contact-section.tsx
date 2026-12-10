import { FaqAccordion } from "@/components/faq-accordion";
import { HomeContactSection } from "@/components/home/home-contact-section";
import type { HomeContact } from "@/components/home/types";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import type { FaqItem } from "@/lib/site-content";

type Props = {
  locale: PublicLocale;
  faq: FaqItem[];
  showFaq: boolean;
  showContact: boolean;
  contact: HomeContact | null;
  address: string | null;
  phone: string | null;
  email: string | null;
};

/** FAQ accordion and contact card side by side on desktop. */
export function HomeFaqContactSection({
  locale,
  faq,
  showFaq,
  showContact,
  contact,
  address,
  phone,
  email,
}: Props) {
  const copy = t(locale);
  if (!showFaq && !showContact) return null;

  return (
    <section className="border-b border-line bg-ink text-cream" data-testid="home-faq-contact">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-16 md:grid-cols-2 md:gap-12 md:py-24">
        {showFaq ? (
          <div>
            <h2 className="font-display text-5xl tracking-wide">{copy.home.faqTitle}</h2>
            <p className="mt-3 text-muted">{copy.home.faqIntro}</p>
            <div className="mt-8">
              <FaqAccordion items={faq} tone="dark" />
            </div>
          </div>
        ) : null}
        {showContact ? (
          <HomeContactSection
            locale={locale}
            contact={contact}
            address={address}
            phone={phone}
            email={email}
            embedded
          />
        ) : null}
      </div>
    </section>
  );
}
