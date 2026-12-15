/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mapsDirectionsUrl } from "@/lib/maps";

vi.mock("next/dynamic", () => ({
  default: () =>
    function MockLeaflet(props: { logoUrl: string; latitude: number; longitude: number }) {
      return (
        <div
          data-testid="club-leaflet-map"
          data-lat={String(props.latitude)}
          data-lng={String(props.longitude)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img data-testid="club-leaflet-pin-logo" src={props.logoUrl} alt="" />
          <div data-testid="club-leaflet-tiles" data-url="https://tile.openstreetmap.org/" />
        </div>
      );
    },
}));

import { ClubMap } from "./club-map";

const copy = {
  loadLabel: "Carregar mapa",
  privacyHint: "privacy",
  howToGet: "Como chegar",
  zoomInLabel: "Aproximar",
  zoomOutLabel: "Afastar",
};

afterEach(() => cleanup());

describe("ClubMap", () => {
  it("does not mount Leaflet tiles before consent", () => {
    render(
      <ClubMap
        latitude={41.0}
        longitude={-8.5}
        address="R. Principal n.º 104"
        clubName="VH Team Fighters"
        logoUrl="/logo.png"
        copy={copy}
      />,
    );
    expect(screen.getByTestId("club-map").getAttribute("data-mode")).toBe("consent");
    expect(screen.queryByTestId("club-leaflet-map")).toBeNull();
    expect(screen.queryByTestId("club-leaflet-tiles")).toBeNull();
    expect(screen.getByTestId("club-map-static-pin")).toBeTruthy();
    expect(screen.getByTestId("club-map-load")).toBeTruthy();
  });

  // The pin, the card and Leaflet's panes use z-index 400–1100; the fixed site header is
  // z-40. Without its own stacking context the map would scroll over the header.
  it("keeps its layers inside the map box, under the fixed header", () => {
    render(
      <ClubMap
        latitude={41.0}
        longitude={-8.5}
        address="R. Principal n.º 104"
        clubName="VH Team Fighters"
        logoUrl="/logo.png"
        copy={copy}
      />,
    );
    const map = screen.getByTestId("club-map");
    expect(map.className).toMatch(/\bisolate\b/);
    fireEvent.click(screen.getByTestId("club-map-load"));
    expect(screen.getByTestId("club-map").className).toMatch(/\bisolate\b/);
  });

  it("uses the club logo on the static pin and after load", () => {
    render(
      <ClubMap
        latitude={41.0}
        longitude={-8.5}
        address="Lobão"
        clubName="VH Team Fighters"
        logoUrl="https://cdn.example/crest.png"
        copy={copy}
      />,
    );
    const staticImg = screen.getByTestId("club-map-static-pin").querySelector("img");
    expect(staticImg?.getAttribute("src")).toBe("https://cdn.example/crest.png");

    fireEvent.click(screen.getByTestId("club-map-load"));
    expect(screen.getByTestId("club-map").getAttribute("data-mode")).toBe("live");
    expect(screen.getByTestId("club-leaflet-pin-logo").getAttribute("src")).toBe(
      "https://cdn.example/crest.png",
    );
    expect(screen.getByTestId("club-leaflet-tiles")).toBeTruthy();
  });

  it("builds Como chegar from coordinates", () => {
    render(
      <ClubMap
        latitude={40.98}
        longitude={-8.47}
        address="R. Principal"
        clubName="VH Team Fighters"
        logoUrl="/logo.png"
        copy={copy}
      />,
    );
    const link = screen.getByTestId("club-map-directions");
    expect(link.getAttribute("href")).toBe(mapsDirectionsUrl(40.98, -8.47));
  });

  it("renders card-only when coordinates are missing", () => {
    render(
      <ClubMap
        latitude={null}
        longitude={null}
        address="R. Principal n.º 104"
        clubName="VH Team Fighters"
        logoUrl="/logo.png"
        copy={copy}
      />,
    );
    expect(screen.getByTestId("club-map").getAttribute("data-mode")).toBe("card-only");
    expect(screen.queryByTestId("club-map-load")).toBeNull();
    expect(screen.getByTestId("club-map-directions")).toBeTruthy();
  });
});
