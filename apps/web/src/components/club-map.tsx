"use client";

import { MediaImage } from "@/components/ui/media-image";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Navigation } from "lucide-react";
import {
  mapsDirectionsUrl,
  mapsSearchUrl,
  safeExternalHttpUrl,
  safePinLogoUrl,
} from "@/lib/maps";

const ClubMapLeaflet = dynamic(() => import("@/components/club-map-leaflet"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-panel-2" aria-hidden />,
});

export type ClubMapCopy = {
  loadLabel: string;
  privacyHint: string;
  howToGet: string;
  zoomInLabel: string;
  zoomOutLabel: string;
};

type Props = {
  /** WGS84 latitude (preferred). */
  lat?: number | null;
  /** WGS84 longitude (preferred). */
  lng?: number | null;
  /** @deprecated Prefer `lat`. */
  latitude?: number | null;
  /** @deprecated Prefer `lng`. */
  longitude?: number | null;
  title?: string;
  /** @deprecated Prefer `title`. */
  clubName?: string;
  address?: string | null;
  /** Optional override; defaults to coords → address search. */
  directionsUrl?: string | null;
  logoUrl?: string | null;
  /** Tailwind height class for the live/consent map shell. */
  heightClass?: string;
  copy: ClubMapCopy;
};

function FloatingCard({
  title,
  address,
  directionsHref,
  howToGet,
  floating,
}: {
  title: string;
  address?: string | null;
  directionsHref: string;
  howToGet: string;
  floating?: boolean;
}) {
  return (
    <div
      className={
        floating
          ? "pointer-events-auto absolute inset-x-4 bottom-4 z-[1100] flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink/95 px-4 py-3 shadow-xl backdrop-blur-md"
          : "flex flex-wrap items-center justify-between gap-3"
      }
      data-testid="club-map-card"
    >
      <div className="min-w-0">
        <p className="font-display text-lg tracking-wide text-cream">{title}</p>
        {address ? <p className="mt-0.5 text-sm text-muted">{address}</p> : null}
      </div>
      <a
        href={directionsHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-strong"
        data-testid="club-map-directions"
      >
        <Navigation className="h-4 w-4" aria-hidden />
        {howToGet}
      </a>
    </div>
  );
}

function StaticPin({ logoUrl }: { logoUrl: string }) {
  return (
    // In the consent column above the text: positioned on its own it sat on top of the hint.
    <div className="pointer-events-none mb-1 shrink-0">
      <div
        className="relative flex h-[76px] w-[76px] items-center justify-center rounded-full border-[3px] border-accent bg-ink shadow-[0_0_0_8px_rgba(217,31,38,0.18)]"
        data-testid="club-map-static-pin"
      >
        <MediaImage
          src={logoUrl}
          alt=""
          width={40}
          height={40}
          className="h-10 w-10 overflow-hidden rounded-full object-cover"
        />
      </div>
      <div
        aria-hidden
        className="mx-auto -mt-1 h-0 w-0 border-x-[8px] border-t-[12px] border-x-transparent border-t-accent"
      />
    </div>
  );
}

/**
 * Reusable on-demand dark Leaflet map (OpenStreetMap tiles + crest pin + consent overlay).
 * Without coordinates, shows the floating card only when an address is present.
 */
export function ClubMap({
  lat,
  lng,
  latitude,
  longitude,
  title,
  clubName,
  address,
  directionsUrl,
  logoUrl,
  heightClass = "h-[360px]",
  copy,
}: Props) {
  const [accepted, setAccepted] = useState(false);
  const resolvedLat = lat ?? latitude ?? null;
  const resolvedLng = lng ?? longitude ?? null;
  const resolvedTitle = title || clubName || "";
  const pinLogo = safePinLogoUrl(logoUrl);
  const hasCoords =
    typeof resolvedLat === "number" &&
    Number.isFinite(resolvedLat) &&
    typeof resolvedLng === "number" &&
    Number.isFinite(resolvedLng);

  const directionsHref =
    safeExternalHttpUrl(directionsUrl) ||
    (hasCoords
      ? mapsDirectionsUrl(resolvedLat!, resolvedLng!)
      : address
        ? mapsSearchUrl(address)
        : "https://www.google.com/maps");

  if (!hasCoords) {
    if (!address) return null;
    return (
      <div
        className="relative overflow-hidden rounded-[14px] border border-line bg-panel p-4"
        data-testid="club-map"
        data-mode="card-only"
      >
        <FloatingCard
          title={resolvedTitle}
          address={address}
          directionsHref={directionsHref}
          howToGet={copy.howToGet}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative isolate overflow-hidden rounded-[14px] border border-line bg-panel-2 ${heightClass}`}
      data-testid="club-map"
      data-mode={accepted ? "live" : "consent"}
      data-lat={String(resolvedLat)}
      data-lng={String(resolvedLng)}
    >
      {accepted ? (
        <ClubMapLeaflet
          latitude={resolvedLat!}
          longitude={resolvedLng!}
          logoUrl={pinLogo}
          clubName={resolvedTitle}
          zoomInLabel={copy.zoomInLabel}
          zoomOutLabel={copy.zoomOutLabel}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-panel to-ink">
          <div className="absolute inset-0 z-[600] flex flex-col items-center justify-center gap-3 px-6 pb-24 text-center">
            <StaticPin logoUrl={pinLogo} />
            <p className="max-w-sm text-sm text-muted">{copy.privacyHint}</p>
            <button
              type="button"
              onClick={() => setAccepted(true)}
              className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-strong"
              data-testid="club-map-load"
            >
              {copy.loadLabel}
            </button>
          </div>
        </div>
      )}
      <FloatingCard
        title={resolvedTitle}
        address={address}
        directionsHref={directionsHref}
        howToGet={copy.howToGet}
        floating
      />
    </div>
  );
}
