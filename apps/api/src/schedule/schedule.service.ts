import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { TrainingSlot } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { UpsertSlotDto } from "./schedule.dto";

const CACHE_KEY = "public:schedule";

@Injectable()
export class ScheduleService {
  constructor(
    @InjectRepository(TrainingSlot)
    private readonly slots: Repository<TrainingSlot>,
    private readonly redis: RedisService,
  ) {}

  async listPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const slots = await this.slots.find({
      where: { published: true },
      order: { sortOrder: "ASC", startTime: "ASC" },
    });
    await this.redis.setJson(CACHE_KEY, slots, 120);
    return slots;
  }

  async listAdmin() {
    return this.slots.find({
      order: { sortOrder: "ASC", day: "ASC" },
    });
  }

  async create(dto: UpsertSlotDto) {
    const slot = await this.slots.save(this.slots.create(dto));
    await this.redis.del(CACHE_KEY);
    return slot;
  }

  async update(id: string, dto: UpsertSlotDto) {
    const existing = await this.slots.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const slot = await this.slots.save(Object.assign(existing, stripUndefined(dto)));
    await this.redis.del(CACHE_KEY);
    return slot;
  }

  async remove(id: string) {
    const existing = await this.slots.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.slots.remove(existing);
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }

  async get(id: string) {
    const slot = await this.slots.findOneBy({ id });
    if (!slot) throw new NotFoundException();
    return slot;
  }
}
