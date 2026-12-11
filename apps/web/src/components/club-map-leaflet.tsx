"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { DARK_TILE_PANE_CLASS, OSM_ATTRIBUTION, OSM_TILE_URL, clubPinIconHtml } from "@/lib/maps";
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
  return L.divIcon({
    className: "",
    html: clubPinIconHtml(logoUrl),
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

/** Interactive dark OpenStreetMap map with the club crest pin (client-only). */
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
      className={`h-full w-full ${DARK_TILE_PANE_CLASS} [&_.leaflet-control-attribution]:bg-ink/80 [&_.leaflet-control-attribution]:text-[10px] [&_.leaflet-control-attribution]:text-muted`}
      zoomControl={false}
      attributionControl
      data-testid="club-leaflet-map"
    >
      <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
      <Marker position={[latitude, longitude]} icon={icon} title={clubName} />
      <ZoomControls zoomInLabel={zoomInLabel} zoomOutLabel={zoomOutLabel} />
      <ClickToEnableScroll />
    </MapContainer>
  );
}
