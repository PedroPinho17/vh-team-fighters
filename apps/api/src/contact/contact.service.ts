import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ContactSettings } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { UpdateContactDto } from "./contact.dto";

const CACHE_KEY = "public:contact";

@Injectable()
export class ContactService {
  constructor(
    @InjectRepository(ContactSettings)
    private readonly contacts: Repository<ContactSettings>,
    private readonly redis: RedisService,
  ) {}

  async getPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const rows = await this.contacts.find({ order: { createdAt: "ASC" }, take: 1 });
    if (!rows[0]) throw new NotFoundException("Contact not configured");
    await this.redis.setJson(CACHE_KEY, rows[0], 120);
    return rows[0];
  }

  async getAdmin() {
    const rows = await this.contacts.find({ order: { createdAt: "ASC" }, take: 1 });
    return rows[0] ?? null;
  }

  async update(dto: UpdateContactDto) {
    const existing = await this.contacts.find({ order: { createdAt: "ASC" }, take: 1 });
    const data = {
      address: dto.address,
      mapEmbedUrl: dto.mapEmbedUrl,
      latitude: dto.latitude,
      longitude: dto.longitude,
      phone: dto.phone,
      email: dto.email,
      instagramUrl: dto.instagramUrl,
      facebookUrl: dto.facebookUrl,
      youtubeUrl: dto.youtubeUrl,
      ...(dto.openingHours !== undefined ? { openingHours: dto.openingHours } : {}),
    };
    const contact = existing[0]
      ? await this.contacts.save(Object.assign(existing[0], stripUndefined(data)))
      : await this.contacts.save(this.contacts.create(stripUndefined(data)));
    await this.redis.del(CACHE_KEY);
    return contact;
  }
}
