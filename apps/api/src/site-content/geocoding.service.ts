import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";

export const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
/** Upper bound for one Nominatim round-trip so admin requests never hang. */
export const NOMINATIM_TIMEOUT_MS = 8000;
export const NOMINATIM_USER_AGENT =
  "VHTeamFightersAdmin/1.0 (+https://vhteamfighters.pt)";

export const GEOCODE_NOT_FOUND =
  "Não encontrámos coordenadas para esta morada. Confirma o texto e tenta novamente.";
export const GEOCODE_UPSTREAM_FAILED =
  "Não foi possível obter as coordenadas neste momento. Tenta novamente dentro de momentos.";

type NominatimHit = {
  lat?: string;
  lon?: string;
};

@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);

  /**
   * Resolve an address via OpenStreetMap Nominatim (admin-only callers).
   * Always sends an identifying User-Agent as required by Nominatim usage policy.
   */
  async geocodeAddress(address: string): Promise<{ latitude: number; longitude: number }> {
    const q = address.trim();
    if (q.length < 3) {
      throw new NotFoundException(GEOCODE_NOT_FOUND);
    }
    const url = new URL(NOMINATIM_SEARCH_URL);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "1");
    url.searchParams.set("q", q);

    let response: Response;
    try {
      response = await fetch(url.toString(), {
        headers: {
          "User-Agent": NOMINATIM_USER_AGENT,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(NOMINATIM_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`Nominatim fetch failed: ${String(error)}`);
      throw new BadGatewayException(GEOCODE_UPSTREAM_FAILED);
    }

    if (!response.ok) {
      this.logger.warn(`Nominatim HTTP ${response.status}`);
      throw new BadGatewayException(GEOCODE_UPSTREAM_FAILED);
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      this.logger.warn(`Nominatim JSON parse failed: ${String(error)}`);
      throw new BadGatewayException(GEOCODE_UPSTREAM_FAILED);
    }

    if (!Array.isArray(data) || data.length === 0) {
      throw new NotFoundException(GEOCODE_NOT_FOUND);
    }

    const hit = data[0] as NominatimHit;
    const latitude = Number(hit.lat);
    const longitude = Number(hit.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new NotFoundException(GEOCODE_NOT_FOUND);
    }

    return { latitude, longitude };
  }
}
