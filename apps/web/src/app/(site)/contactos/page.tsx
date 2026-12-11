import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { publicGet } from "@/lib/api";
import { EnrollmentForm } from "@/components/enrollment-form";
import { EnrollmentsClosed } from "@/components/enrollments-closed";
import { ClubMap } from "@/components/club-map";
import { getBranding } from "@/lib/branding";
import { getPublicModules } from "@/lib/modules";
import { mapsDirectionsUrl, mapsSearchUrl, resolveGymMapCoordinates } from "@/lib/maps";
import { getSiteContent, pageOf, whatsappDigits } from "@/lib/site-content";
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
  latitude?: number | null;
  longitude?: number | null;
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
  const messages = t(locale);
  const [contact, modules, content, branding] = await Promise.all([
    publicGet<Contact>("/api/public/contact").catch(() => null),
    getPublicModules(),
    getSiteContent(),
    getBranding().catch(() => null),
  ]);
  const page = pageOf(content, "contactos");
  const hours = [...(contact?.openingHours ?? [])].sort(
    (a, b) => dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day),
  );
  const homeCopy = messages.home;
  const phone = contact?.phone?.trim() || null;
  const email = contact?.email?.trim() || null;
  const address = contact?.address?.trim() || null;
  const waDigits =
    whatsappDigits(content.settings?.associationWhatsapp) || whatsappDigits(phone);
  const associationAddress = content.settings?.associationAddress?.trim() || null;
  const associationInstagram = content.settings?.associationInstagram?.trim() || null;
  const clubName = content.settings?.clubName?.trim() || "VH Team Fighters";
  // Club crest from the backoffice (same as header/footer); getBranding falls back to /logo.png.
  const logoUrl = branding?.logoUrl?.trim() || "/logo.png";
  const gymCoords = resolveGymMapCoordinates({
    latitude: contact?.latitude,
    longitude: contact?.longitude,
    mapEmbedUrl: contact?.mapEmbedUrl,
    address,
  });
  const showMap = Boolean(gymCoords || address);
  const showAssociationCard = Boolean(associationAddress || associationInstagram);

  return (
    <div className="bg-ink pt-10 text-cream md:pt-14">
      <div className="mx-auto max-w-[1200px] px-6 pb-20">
        <h1 className="font-display text-6xl tracking-wide md:text-7xl lg:text-[5.5rem]">
          {page?.title?.trim() || copy.talkTitle}
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-cream/85">
          {page?.intro?.trim() || copy.talkIntro}
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {phone ? (
            <a
              href={`tel:${phone.replace(/\s/g, "")}`}
              className="flex min-h-[5.5rem] items-center gap-4 rounded-xl border border-line bg-panel p-4 transition hover:border-accent"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg bg-accent text-white">
                <Phone className="h-5 w-5" aria-hidden />
              </span>
              <span>
                <span className="block text-xs uppercase tracking-widest text-muted">{copy.callLabel}</span>
                <span className="mt-1 block font-semibold text-cream">{phone}</span>
              </span>
            </a>
          ) : null}
          {waDigits ? (
            <a
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[5.5rem] items-center gap-4 rounded-xl border border-line bg-panel p-4 transition hover:border-accent"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-line-strong text-cream">
                <MessageCircle className="h-5 w-5" aria-hidden />
              </span>
              <span>
                <span className="block text-xs uppercase tracking-widest text-muted">
                  {copy.whatsappLabel}
                </span>
                <span className="mt-1 block font-semibold text-cream">{copy.whatsappAction}</span>
              </span>
            </a>
          ) : null}
          {email ? (
            <a
              href={`mailto:${email}`}
              className="flex min-h-[5.5rem] items-center gap-4 rounded-xl border border-line bg-panel p-4 transition hover:border-accent"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-line-strong text-cream">
                <Mail className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-xs uppercase tracking-widest text-muted">{copy.emailLabel}</span>
                <span className="mt-1 block break-all font-semibold text-cream">{email}</span>
              </span>
            </a>
          ) : null}
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-2">
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-4xl tracking-wide">{copy.leaveRequest}</h2>
              <p className="mt-2 text-sm text-muted">{copy.responseTime}</p>
              <div className="mt-6">
                {modules.enrollments ? (
                  <EnrollmentForm locale={locale} />
                ) : (
                  <EnrollmentsClosed locale={locale} />
                )}
              </div>
            </div>

            {showAssociationCard ? (
              <div
                className="rounded-xl border border-line bg-panel p-5"
                data-testid="contactos-association-card"
              >
                <h2 className="font-display text-2xl tracking-wide">{copy.associationCard}</h2>
                {associationAddress ? (
                  <p className="mt-3 text-sm text-cream/85">{associationAddress}</p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-4">
                  {associationInstagram ? (
                    <a
                      href={
                        associationInstagram.startsWith("http")
                          ? associationInstagram
                          : `https://instagram.com/${associationInstagram.replace(/^@/, "")}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center text-accent-bright underline"
                    >
                      Instagram
                    </a>
                  ) : null}
                  {contact?.facebookUrl ? (
                    <a
                      href={contact.facebookUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center text-accent-bright underline"
                    >
                      Facebook
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-6">
            {showMap ? (
              <div data-testid="contactos-gym-map">
                <ClubMap
                  lat={gymCoords?.lat}
                  lng={gymCoords?.lng}
                  address={address}
                  title={clubName}
                  logoUrl={logoUrl}
                  copy={{
                    loadLabel: homeCopy.loadMap,
                    privacyHint: homeCopy.mapPrivacy,
                    howToGet: messages.howToGet,
                    zoomInLabel: homeCopy.mapZoomIn,
                    zoomOutLabel: homeCopy.mapZoomOut,
                  }}
                />
                {address ? (
                  <div className="mt-5 rounded-xl border border-line bg-panel p-5">
                    <p className="text-xs uppercase tracking-widest text-muted">{copy.address}</p>
                    <p className="mt-2 text-base">{address}</p>
                    <a
                      href={
                        gymCoords
                          ? mapsDirectionsUrl(gymCoords.lat, gymCoords.lng)
                          : mapsSearchUrl(address)
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
                    >
                      {messages.howToGet}
                      <span aria-hidden className="ml-1">
                        →
                      </span>
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}

            {!!hours.length && (
              <div className="rounded-xl border border-line bg-panel p-5">
                <h2 className="font-display text-2xl tracking-wide">{copy.hoursTitle}</h2>
                <ul className="mt-4 space-y-2 text-sm">
                  {hours.map((h) => (
                    <li key={h.day} className="flex justify-between gap-3 border-b border-line py-2 last:border-0">
                      <span className="font-semibold">{weekdayLabel(h.day, locale)}</span>
                      <span className="text-cream/85">
                        {h.closed ? copy.closed : `${h.open}–${h.close}`}
                      </span>
                    </li>
                  ))}
                </ul>
                <Link
                  href="/horarios"
                  className="mt-4 inline-flex min-h-11 items-center text-sm text-accent-bright hover:text-cream"
                >
                  {copy.classScheduleLink}
                  <span aria-hidden className="ml-1">
                    →
                  </span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
