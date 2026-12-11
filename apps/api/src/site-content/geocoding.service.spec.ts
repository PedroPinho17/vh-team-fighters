import { BadGatewayException, NotFoundException } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GEOCODE_NOT_FOUND,
  GEOCODE_UPSTREAM_FAILED,
  GeocodingService,
  NOMINATIM_SEARCH_URL,
  NOMINATIM_TIMEOUT_MS,
  NOMINATIM_USER_AGENT,
} from "./geocoding.service";

describe("GeocodingService", () => {
  const service = new GeocodingService();
  const fetchMock = vi.fn();

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  function stubFetch() {
    vi.stubGlobal("fetch", fetchMock);
  }

  it("returns coordinates from the first Nominatim hit and sends User-Agent", async () => {
    stubFetch();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => [{ lat: "40.9927", lon: "-8.4879" }],
    });

    await expect(service.geocodeAddress("Rua São Roque 214")).resolves.toEqual({
      latitude: 40.9927,
      longitude: -8.4879,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(NOMINATIM_SEARCH_URL);
    expect(url).toContain("format=json");
    expect(url).toContain("limit=1");
    expect(url).toContain("q=Rua+S%C3%A3o+Roque+214");
    expect(init.headers).toMatchObject({
      "User-Agent": NOMINATIM_USER_AGENT,
      Accept: "application/json",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(NOMINATIM_TIMEOUT_MS).toBeGreaterThan(0);
    expect(NOMINATIM_TIMEOUT_MS).toBeLessThanOrEqual(15_000);
  });

  it("rejects a blank address without calling Nominatim", async () => {
    stubFetch();
    await expect(service.geocodeAddress("    ")).rejects.toBeInstanceOf(NotFoundException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps an upstream timeout to a generic BadGateway error", async () => {
    stubFetch();
    fetchMock.mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));
    await expect(service.geocodeAddress("Rua X")).rejects.toMatchObject({
      message: GEOCODE_UPSTREAM_FAILED,
    });
  });

  it("throws a clear not-found error when Nominatim returns no results", async () => {
    stubFetch();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => [],
    });

    await expect(service.geocodeAddress("morada inventada")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.geocodeAddress("morada inventada")).rejects.toMatchObject({
      message: GEOCODE_NOT_FOUND,
    });
  });

  it("throws when Nominatim returns a non-OK status", async () => {
    stubFetch();
    fetchMock.mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => [],
    });

    await expect(service.geocodeAddress("Rua X")).rejects.toBeInstanceOf(BadGatewayException);
    await expect(service.geocodeAddress("Rua X")).rejects.toMatchObject({
      message: GEOCODE_UPSTREAM_FAILED,
    });
  });

  it("throws when fetch itself fails", async () => {
    stubFetch();
    fetchMock.mockRejectedValue(new Error("network down"));

    await expect(service.geocodeAddress("Rua X")).rejects.toBeInstanceOf(BadGatewayException);
    await expect(service.geocodeAddress("Rua X")).rejects.toMatchObject({
      message: GEOCODE_UPSTREAM_FAILED,
    });
  });
});
