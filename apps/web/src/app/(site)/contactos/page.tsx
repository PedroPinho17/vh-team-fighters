import { publicGet } from "@/lib/api";
import { EnrollmentForm } from "@/components/enrollment-form";
import { EnrollmentsClosed } from "@/components/enrollments-closed";
import { PublicContactMap } from "@/components/public-contact-map";
import { getPublicModules } from "@/lib/modules";
import { resolveMapEmbedUrl } from "@/lib/maps";
import { getSiteContent, pageOf } from "@/lib/site-content";
import { getRequestLocale } from "@/lib/locale-server";
import { t, weekdayLabel } from "@/lib/i18n";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const [content, locale] = await Promise.all([getSiteContent(), getRequestLocale()]);
  const copy = t(locale).contact;
  const page = pageOf(content, "contactos");
  return {
    title: page?.seoTitle ?? page?.title ?? copy.fallbackTitle,
    description: page?.seoDescription ?? page?.intro ?? copy.metaDescription,
  };
}

type OpeningHour = {
  day: string;
  open?: string;
  close?: string;
  closed?: boolean;
};

type Contact = {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  youtubeUrl?: string | null;
  mapEmbedUrl?: string | null;
  openingHours?: OpeningHour[] | null;
};

const dayOrder = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

export default async function ContactosPage() {
  const locale = await getRequestLocale();
  const copy = t(locale).contact;
  const [contact, modules, content] = await Promise.all([
    publicGet<Contact>("/api/public/contact").catch(() => null),
    getPublicModules(),
    getSiteContent(),
  ]);
  const page = pageOf(content, "contactos");
  const hours = [...(contact?.openingHours ?? [])].sort(
    (a, b) => dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day),
  );
  const homeCopy = t(locale).home;
  const footerCopy = t(locale).footer;
  const showMap = Boolean(
    resolveMapEmbedUrl(contact?.mapEmbedUrl, contact?.address) || contact?.address?.trim(),
  );

  return (
    <div className="bg-ink pt-10 text-cream md:pt-14">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 lg:grid-cols-2">
        <div>
          <h1 className="font-display text-6xl tracking-wide">
            {page?.title ?? copy.fallbackTitle}
          </h1>
          <p className="mt-4 text-cream/85">
            {page?.intro ?? copy.fallbackIntro}
          </p>
          <dl className="mt-10 space-y-4 text-sm">
            {contact?.address && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.address}</dt>
                <dd className="mt-1 text-base">{contact.address}</dd>
              </div>
            )}
            {contact?.phone && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.phone}</dt>
                <dd className="mt-1 text-base">
                  <a href={`tel:${contact.phone.replace(/\s/g, "")}`}>{contact.phone}</a>
                </dd>
              </div>
            )}
            {contact?.email && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.email}</dt>
                <dd className="mt-1 text-base">
                  <a href={`mailto:${contact.email}`}>{contact.email}</a>
                </dd>
              </div>
            )}
            {(contact?.instagramUrl || contact?.facebookUrl || contact?.youtubeUrl) && (
              <div>
                <dt className="uppercase tracking-widest text-muted">{copy.social}</dt>
                <dd className="mt-1 flex flex-wrap gap-4">
                  {contact.instagramUrl && (
                    <a
                      href={contact.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center text-accent-bright underline"
                    >
                      Instagram
                    </a>
                  )}
                  {contact.facebookUrl && (
                    <a
                      href={contact.facebookUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center text-accent-bright underline"
                    >
                      Facebook
                    </a>
                  )}
                  {contact.youtubeUrl && (
                    <a
                      href={contact.youtubeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center text-accent-bright underline"
                    >
                      YouTube
                    </a>
                  )}
                </dd>
              </div>
            )}
          </dl>

          {!!hours.length && (
            <div className="mt-10">
              <h2 className="font-display text-3xl tracking-wide">{copy.hoursTitle}</h2>
              <ul className="mt-4 divide-y divide-line border border-line bg-panel">
                {hours.map((h) => (
                  <li key={h.day} className="flex justify-between px-4 py-3 text-sm">
                    <span className="font-semibold">{weekdayLabel(h.day, locale)}</span>
                    <span className="text-cream/85">
                      {h.closed ? copy.closed : `${h.open}–${h.close}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showMap && (
            <div className="mt-10">
              <PublicContactMap
                mapEmbedUrl={contact?.mapEmbedUrl}
                address={contact?.address}
                title={copy.mapTitle}
                privacyHint={homeCopy.mapPrivacy}
                loadLabel={homeCopy.loadMap}
                openMapExternalLabel={homeCopy.openMapExternal}
                externalMapLabel={footerCopy.map}
              />
            </div>
          )}
        </div>
        <div>
          <h2 className="font-display text-4xl tracking-wide">{copy.enrollTitle}</h2>
          <div className="mt-6">
            {modules.enrollments ? <EnrollmentForm locale={locale} /> : <EnrollmentsClosed locale={locale} />}
          </div>
        </div>
      </div>
    </div>
  );
}
