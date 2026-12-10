import { Inject, Injectable, Optional } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { SiteHome, SiteSettings } from "@vh/database";
import { Repository } from "typeorm";
import { MediaService } from "../media/media.service";
import { DEFAULT_CLUB_NAME, type PdfClubBrand } from "./pdf-brand";

/** Loads club name, address and emblem for branded PDF exports. */
@Injectable()
export class PdfBrandService {
  constructor(
    @InjectRepository(SiteSettings) private readonly settings: Repository<SiteSettings>,
    @InjectRepository(SiteHome) private readonly homes: Repository<SiteHome>,
    @Optional() @Inject(MediaService) private readonly media?: MediaService,
  ) {}

  async loadClubBrand(): Promise<PdfClubBrand> {
    const [settings] = await this.settings.find({ take: 1 });
    const [home] = await this.homes.find({ take: 1 });
    let logo: Buffer | null = null;
    const key = home?.logoKey?.trim();
    if (key && this.media) {
      logo = await this.media.tryGetObjectBuffer(key);
    }
    return {
      name: settings?.clubName?.trim() || DEFAULT_CLUB_NAME,
      address: settings?.associationAddress ?? null,
      whatsapp: settings?.associationWhatsapp ?? null,
      instagram: settings?.associationInstagram ?? null,
      logo,
    };
  }
}
