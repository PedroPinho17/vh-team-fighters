"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Navigation } from "lucide-react";
import { mapsDirectionsUrl, mapsSearchUrl } from "@/lib/maps";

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
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  clubName: string;
  logoUrl: string;
  copy: ClubMapCopy;
};

function FloatingCard({
  clubName,
  address,
  directionsHref,
  howToGet,
  floating,
}: {
  clubName: string;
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
        <p className="font-display text-lg tracking-wide text-cream">{clubName}</p>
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
    <div className="pointer-events-none absolute left-1/2 top-[38%] z-[500] -translate-x-1/2 -translate-y-1/2">
      <div
        className="relative flex h-[76px] w-[76px] items-center justify-center rounded-full border-[3px] border-accent bg-ink shadow-[0_0_0_8px_rgba(217,31,38,0.18)]"
        data-testid="club-map-static-pin"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" className="h-10 w-10 object-contain" />
      </div>
      <div
        aria-hidden
        className="mx-auto -mt-1 h-0 w-0 border-x-[8px] border-t-[12px] border-x-transparent border-t-accent"
      />
    </div>
  );
}

/**
 * On-demand dark Leaflet map with club crest pin.
 * Tiles load only after "Carregar mapa". Without coordinates, shows the card only.
 */
export function ClubMap({
  latitude,
  longitude,
  address,
  clubName,
  logoUrl,
  copy,
}: Props) {
  const [accepted, setAccepted] = useState(false);
  const hasCoords =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    typeof longitude === "number" &&
    Number.isFinite(longitude);

  const directionsHref = hasCoords
    ? mapsDirectionsUrl(latitude!, longitude!)
    : address
      ? mapsSearchUrl(address)
      : "https://www.google.com/maps";

  if (!hasCoords) {
    if (!address) return null;
    return (
      <div
        className="relative overflow-hidden rounded-[14px] border border-line bg-panel p-4"
        data-testid="club-map"
        data-mode="card-only"
      >
        <FloatingCard
          clubName={clubName}
          address={address}
          directionsHref={directionsHref}
          howToGet={copy.howToGet}
        />
      </div>
    );
  }

  return (
    <div
      className="relative h-[360px] overflow-hidden rounded-[14px] border border-line bg-panel-2"
      data-testid="club-map"
      data-mode={accepted ? "live" : "consent"}
      data-lat={String(latitude)}
      data-lng={String(longitude)}
    >
      {accepted ? (
        <ClubMapLeaflet
          latitude={latitude!}
          longitude={longitude!}
          logoUrl={logoUrl}
          clubName={clubName}
          zoomInLabel={copy.zoomInLabel}
          zoomOutLabel={copy.zoomOutLabel}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-panel to-ink">
          <StaticPin logoUrl={logoUrl} />
          <div className="absolute inset-0 z-[600] flex flex-col items-center justify-center gap-3 px-6 pb-24 text-center">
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
        clubName={clubName}
        address={address}
        directionsHref={directionsHref}
        howToGet={copy.howToGet}
        floating
      />
    </div>
  );
}
