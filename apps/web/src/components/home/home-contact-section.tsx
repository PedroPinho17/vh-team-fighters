import Link from "next/link";
import { PublicContactMap } from "@/components/public-contact-map";
import type { PublicLocale } from "@/lib/locale";
import { t, weekdayLabel } from "@/lib/i18n";
import { mapsSearchUrl } from "@/lib/maps";
import { WEEK_DAY_ORDER } from "@/lib/schedule-week";
import type { HomeContact } from "./types";

type Props = {
  locale: PublicLocale;
  contact: HomeContact | null;
  address: string | null;
  phone: string | null;
  email: string | null;
};

function SocialLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-accent-bright underline">
      {label}
    </a>
  );
}

export function HomeContactSection({ locale, contact, address, phone, email }: Props) {
  const copy = t(locale);
  const hours = [...(contact?.openingHours ?? [])].sort(
    (a, b) =>
      WEEK_DAY_ORDER.indexOf(a.day as (typeof WEEK_DAY_ORDER)[number]) -
      WEEK_DAY_ORDER.indexOf(b.day as (typeof WEEK_DAY_ORDER)[number]),
  );
  const hasSocial = contact?.instagramUrl || contact?.facebookUrl || contact?.youtubeUrl;

  return (
    <section className="border-t border-line bg-panel text-cream">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2 md:py-24">
        <div>
          <h2 className="font-display text-5xl tracking-wide">{copy.footer.contact}</h2>
          <dl className="mt-8 space-y-4 text-sm">
            {address && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.contact.address}</dt>
                <dd className="mt-1 text-base">
                  {address}
                  <a
                    href={mapsSearchUrl(address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
                  >
                    {copy.howToGet}
                  </a>
                </dd>
              </div>
            )}
            {phone && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.contact.phone}</dt>
                <dd className="mt-1 text-base">
                  <a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a>
                </dd>
              </div>
            )}
            {email && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.contact.email}</dt>
                <dd className="mt-1 text-base">
                  <a href={`mailto:${email}`}>{email}</a>
                </dd>
              </div>
            )}
            {hasSocial && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.contact.social}</dt>
                <dd className="mt-1 flex flex-wrap gap-4">
                  {contact?.instagramUrl && <SocialLink href={contact.instagramUrl} label="Instagram" />}
                  {contact?.facebookUrl && <SocialLink href={contact.facebookUrl} label="Facebook" />}
                  {contact?.youtubeUrl && <SocialLink href={contact.youtubeUrl} label="YouTube" />}
                </dd>
              </div>
            )}
          </dl>
          {hours.length > 0 && (
            <div className="mt-8">
              <h3 className="font-display text-2xl tracking-wide">{copy.contact.hoursTitle}</h3>
              <ul className="mt-3 divide-y divide-line border border-line bg-ink text-sm">
                {hours.map((h) => (
                  <li key={h.day} className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold">{weekdayLabel(h.day, locale)}</span>
                    <span className="text-cream/85">
                      {h.closed ? copy.contact.closed : `${h.open}–${h.close}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Link
            href="/contactos"
            className="mt-8 inline-flex h-12 items-center rounded-md border border-cream/30 px-6 font-semibold text-cream transition hover:border-accent hover:text-accent-bright"
          >
            {copy.home.sendMessage}
          </Link>
        </div>
        <div>
          <PublicContactMap
            mapEmbedUrl={contact?.mapEmbedUrl}
            address={address}
            title={copy.contact.mapTitle}
            privacyHint={copy.home.mapPrivacy}
            loadLabel={copy.home.loadMap}
            openMapExternalLabel={copy.home.openMapExternal}
            externalMapLabel={copy.footer.map}
          />
        </div>
      </div>
    </section>
  );
}
