"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { CARTO_ATTRIBUTION, CARTO_DARK_TILES } from "@/lib/maps";
import "leaflet/dist/leaflet.css";

type Props = {
  latitude: number;
  longitude: number;
  logoUrl: string;
  clubName: string;
  zoomInLabel: string;
  zoomOutLabel: string;
};

function ClubPinIcon(logoUrl: string) {
  const safe = logoUrl.replace(/"/g, "&quot;");
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:76px;height:92px" aria-hidden="true" data-testid="club-leaflet-pin">
      <div style="position:absolute;left:50%;top:38px;width:76px;height:76px;transform:translate(-50%,-50%);border-radius:9999px;box-shadow:0 0 0 8px rgba(217,31,38,.18);pointer-events:none"></div>
      <div style="position:absolute;left:50%;top:0;display:flex;width:76px;height:76px;transform:translateX(-50%);align-items:center;justify-content:center;border-radius:9999px;border:3px solid #d91f26;background:#0b0b0c">
        <img src="${safe}" alt="" style="width:40px;height:40px;object-fit:contain" data-testid="club-leaflet-pin-logo" />
      </div>
      <div style="position:absolute;left:50%;bottom:0;width:0;height:0;transform:translateX(-50%);border-left:8px solid transparent;border-right:8px solid transparent;border-top:14px solid #d91f26"></div>
    </div>`,
    iconSize: [76, 92],
    iconAnchor: [38, 92],
    popupAnchor: [0, -76],
  });
}

function ZoomControls({ zoomInLabel, zoomOutLabel }: { zoomInLabel: string; zoomOutLabel: string }) {
  const map = useMap();
  return (
    <div className="absolute right-3 top-3 z-[1000] flex flex-col overflow-hidden rounded-md border border-line bg-ink/95 shadow-lg">
      <button
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center text-cream hover:bg-panel"
        aria-label={zoomInLabel}
        onClick={() => map.zoomIn()}
      >
        +
      </button>
      <button
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center border-t border-line text-cream hover:bg-panel"
        aria-label={zoomOutLabel}
        onClick={() => map.zoomOut()}
      >
        −
      </button>
    </div>
  );
}

/** Enable scroll-wheel zoom only after the user clicks the map. */
function ClickToEnableScroll() {
  const map = useMapEvents({
    click() {
      map.scrollWheelZoom.enable();
    },
  });
  useEffect(() => {
    map.scrollWheelZoom.disable();
  }, [map]);
  return null;
}

/** Interactive dark CARTO map with the club crest pin (client-only). */
export default function ClubMapLeaflet({
  latitude,
  longitude,
  logoUrl,
  clubName,
  zoomInLabel,
  zoomOutLabel,
}: Props) {
  const icon = useMemo(() => ClubPinIcon(logoUrl), [logoUrl]);

  return (
    <MapContainer
      center={[latitude, longitude]}
      zoom={16}
      className="h-full w-full [&_.leaflet-control-attribution]:bg-ink/80 [&_.leaflet-control-attribution]:text-[10px] [&_.leaflet-control-attribution]:text-muted"
      zoomControl={false}
      attributionControl
      data-testid="club-leaflet-map"
    >
      <TileLayer url={CARTO_DARK_TILES} attribution={CARTO_ATTRIBUTION} subdomains="abcd" />
      <Marker position={[latitude, longitude]} icon={icon} title={clubName} />
      <ZoomControls zoomInLabel={zoomInLabel} zoomOutLabel={zoomOutLabel} />
      <ClickToEnableScroll />
    </MapContainer>
  );
}
