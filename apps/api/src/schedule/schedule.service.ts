import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Modality, TrainingSlot } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { UpsertSlotDto } from "./schedule.dto";

const CACHE_KEY = "public:schedule";

@Injectable()
export class ScheduleService {
  constructor(
    @InjectRepository(TrainingSlot)
    private readonly slots: Repository<TrainingSlot>,
    private readonly redis: RedisService,
    @InjectRepository(Modality)
    private readonly modalities: Repository<Modality>,
  ) {}

  async listPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const slots = await this.slots.find({
      where: { published: true },
      order: { sortOrder: "ASC", startTime: "ASC" },
      relations: ["modalityRef"],
    });
    const presented = slots.map((slot) => this.present(slot));
    await this.redis.setJson(CACHE_KEY, presented, 120);
    return presented;
  }

  async listAdmin() {
    const slots = await this.slots.find({
      order: { sortOrder: "ASC", day: "ASC" },
      relations: ["modalityRef"],
    });
    return slots.map((slot) => this.present(slot));
  }

  async create(dto: UpsertSlotDto) {
    const data = await this.withSyncedModality(dto);
    const sortOrder = data.sortOrder ?? (await nextSortOrder(this.slots, "sortOrder"));
    const slot = await this.slots.save(this.slots.create({ ...data, sortOrder }));
    await this.redis.del(CACHE_KEY);
    return this.present(slot);
  }

  async update(id: string, dto: UpsertSlotDto) {
    const existing = await this.slots.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const data = await this.withSyncedModality(dto, existing);
    const slot = await this.slots.save(Object.assign(existing, stripUndefined(data)));
    await this.redis.del(CACHE_KEY);
    return this.present(slot);
  }

  async remove(id: string) {
    const existing = await this.slots.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.slots.remove(existing);
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }

  async get(id: string) {
    const slot = await this.slots.findOne({
      where: { id },
      relations: ["modalityRef"],
    });
    if (!slot) throw new NotFoundException();
    return this.present(slot);
  }

  /** Admin read-by-id (same presentation as the admin list rows). */
  getAdmin(id: string) {
    return this.get(id);
  }

  /**
   * When modalityId is set, catalogue name is the source of truth for display.
   * Free-text slots (no FK) keep the legacy column. Drop nested relation from JSON.
   */
  private present(slot: TrainingSlot): TrainingSlot {
    const { modalityRef, ...rest } = slot;
    return {
      ...rest,
      modality: modalityRef?.name ?? slot.modality,
    } as TrainingSlot;
  }

  /**
   * When an admin picks a catalogue modality, store the FK and copy its name into
   * the legacy text column. A free-text name that matches a modality is linked too.
   */
  private async withSyncedModality<T extends Partial<UpsertSlotDto>>(
    dto: T,
    existing?: TrainingSlot,
  ): Promise<T> {
    const next = { ...dto };
    if (typeof next.modalityId === "string" && next.modalityId.trim() === "") {
      next.modalityId = null;
    }
    if (next.modalityId) {
      const modality = await this.modalities.findOneBy({ id: next.modalityId });
      if (!modality) throw new BadRequestException("Modalidade não encontrada.");
      next.modality = modality.name;
      return next;
    }
    const text = typeof next.modality === "string" ? next.modality.trim() : "";
    if (!text) return next;
    const match = await this.modalities
      .createQueryBuilder("mod")
      .where(`LOWER(TRIM(mod.name)) = LOWER(TRIM(:name))`, { name: text })
      .getOne();
    if (match) {
      next.modalityId = match.id;
      next.modality = match.name;
    } else if (existing && text !== existing.modality) {
      next.modalityId = null;
    }
    return next;
  }
}
