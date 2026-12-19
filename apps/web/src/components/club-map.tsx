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
  /**
   * Tailwind height class for the live map. In consent mode it becomes a minimum height,
   * so the hint, the button and the address card never get clipped on narrow screens.
   */
  heightClass?: string;
  copy: ClubMapCopy;
};

const CARD_LAYOUT = "flex flex-wrap items-center justify-between gap-3";
const CARD_SURFACE = "rounded-xl border border-line bg-ink/95 px-4 py-3 shadow-xl";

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
  /** overlay: floats over the live map; surface: dark card in normal flow; none: bare row. */
  floating?: "overlay" | "surface";
}) {
  return (
    <div
      className={
        floating === "overlay"
          ? `pointer-events-auto absolute inset-x-4 bottom-4 z-[1100] ${CARD_LAYOUT} ${CARD_SURFACE} backdrop-blur-md`
          : floating === "surface"
            ? `${CARD_LAYOUT} ${CARD_SURFACE}`
            : CARD_LAYOUT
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

  const card = (
    <FloatingCard
      title={resolvedTitle}
      address={address}
      directionsHref={directionsHref}
      howToGet={copy.howToGet}
      floating={accepted ? "overlay" : "surface"}
    />
  );

  if (!accepted) {
    // Normal flow: on narrow screens the card wraps onto two lines and, when it floated,
    // it covered the «Carregar mapa» button. The hidden sizer shares the grid cell with the
    // content, so the caller's height acts as a minimum (Tailwind only emits literal
    // classes, so `h-*` cannot be rewritten to `min-h-*` at runtime).
    return (
      <div
        className="relative isolate grid rounded-[14px] border border-line bg-gradient-to-b from-panel to-ink p-4"
        data-testid="club-map"
        data-mode="consent"
        data-lat={String(resolvedLat)}
        data-lng={String(resolvedLng)}
      >
        <div
          aria-hidden
          className={`col-start-1 row-start-1 -my-4 ${heightClass}`}
          data-testid="club-map-sizer"
        />
        <div className="col-start-1 row-start-1 flex flex-col justify-between gap-4">
          <div
            className="flex flex-1 flex-col items-center justify-center gap-3 px-2 py-4 text-center"
            data-testid="club-map-consent"
          >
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
          {card}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative isolate overflow-hidden rounded-[14px] border border-line bg-panel-2 ${heightClass}`}
      data-testid="club-map"
      data-mode="live"
      data-lat={String(resolvedLat)}
      data-lng={String(resolvedLng)}
    >
      <ClubMapLeaflet
        latitude={resolvedLat!}
        longitude={resolvedLng!}
        logoUrl={pinLogo}
        clubName={resolvedTitle}
        zoomInLabel={copy.zoomInLabel}
        zoomOutLabel={copy.zoomOutLabel}
      />
      {card}
    </div>
  );
}
