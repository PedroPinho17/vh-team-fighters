import { beforeEach, describe, expect, it, vi } from "vitest";
import { PdfBrandService } from "./pdf-brand.service";

describe("PdfBrandService", () => {
  const settings = { find: vi.fn() };
  const homes = { find: vi.fn() };
  const media = { tryGetObjectBuffer: vi.fn() };
  let service: PdfBrandService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PdfBrandService(settings as never, homes as never, media as never);
  });

  it("loads club name, address, contacts and logo when available", async () => {
    settings.find.mockResolvedValue([
      {
        clubName: "VH Team Fighters",
        associationAddress: "Rua X",
        associationWhatsapp: "912",
        associationInstagram: "@vh",
      },
    ]);
    homes.find.mockResolvedValue([{ logoKey: "logos/club.png" }]);
    media.tryGetObjectBuffer.mockResolvedValue(Buffer.from([1, 2, 3]));

    const brand = await service.loadClubBrand();
    expect(brand.name).toBe("VH Team Fighters");
    expect(brand.address).toBe("Rua X");
    expect(brand.whatsapp).toBe("912");
    expect(brand.instagram).toBe("@vh");
    expect(brand.logo).toEqual(Buffer.from([1, 2, 3]));
    expect(media.tryGetObjectBuffer).toHaveBeenCalledWith("logos/club.png");
  });

  it("falls back to the default club name and skips logo when missing", async () => {
    settings.find.mockResolvedValue([]);
    homes.find.mockResolvedValue([{ logoKey: null }]);
    const brand = await service.loadClubBrand();
    expect(brand.name).toBe("VH Team Fighters");
    expect(brand.logo).toBeNull();
    expect(media.tryGetObjectBuffer).not.toHaveBeenCalled();
  });
});
