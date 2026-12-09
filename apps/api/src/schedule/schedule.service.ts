import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import { Modality, TrainingSlot, TrainingSlotModality, WeekDay } from "@vh/database";
import { formatList } from "@vh/shared";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { BulkCreateSlotsDto, UpsertSlotDto } from "./schedule.dto";

const CACHE_KEY = "public:schedule";

export const SLOT_MODALITY_INVALID = "A modalidade escolhida já não existe. Escolhe outra.";
export const SLOT_FREE_TEXT_REQUIRED =
  "Indica um texto livre ou escolhe pelo menos uma modalidade.";
export const SLOT_TIME_ORDER = "A hora de fim tem de ser depois da hora de início.";

type ModalitySummary = { id: string; name: string; slug: string };

export type EnrichedSlot = Omit<TrainingSlot, "slotModalities" | "modalityRef"> & {
  modalityIds: string[];
  modalities: ModalitySummary[];
  /** Non-blocking overlap hints for the admin UI (pt-PT). */
  overlapWarnings?: string[];
};

@Injectable()
export class ScheduleService {
  constructor(
    @InjectRepository(TrainingSlot)
    private readonly slots: Repository<TrainingSlot>,
    @InjectRepository(TrainingSlotModality)
    private readonly slotModalities: Repository<TrainingSlotModality>,
    @InjectRepository(Modality)
    private readonly modalities: Repository<Modality>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  async listPublic(): Promise<EnrichedSlot[]> {
    const cached = await this.redis.getJson<EnrichedSlot[]>(CACHE_KEY);
    if (cached) return cached;
    const slots = await this.slots.find({
      where: { published: true },
      order: { sortOrder: "ASC", startTime: "ASC" },
    });
    const presented = await this.enrich(slots);
    await this.redis.setJson(CACHE_KEY, presented, 120);
    return presented;
  }

  async listAdmin(): Promise<EnrichedSlot[]> {
    const slots = await this.slots.find({
      order: { sortOrder: "ASC", day: "ASC", startTime: "ASC" },
    });
    const enriched = await this.enrich(slots);
    return this.withOverlapWarnings(enriched);
  }

  async get(id: string): Promise<EnrichedSlot> {
    const slot = await this.slots.findOneBy({ id });
    if (!slot) throw new NotFoundException();
    const [enriched] = await this.enrich([slot]);
    return enriched;
  }

  getAdmin(id: string) {
    return this.get(id);
  }

  async create(dto: UpsertSlotDto): Promise<EnrichedSlot> {
    this.assertTimeOrder(dto.startTime, dto.endTime);
    const resolved = await this.resolveModalities(dto);
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.slots, "sortOrder"));

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.withRepository(this.slots);
      const created = repo.create({
        day: dto.day,
        startTime: dto.startTime.trim(),
        endTime: dto.endTime.trim(),
        modality: resolved.label,
        modalityId: resolved.primaryId,
        level: dto.level ?? null,
        note: dto.note ?? null,
        sortOrder,
        published: dto.published ?? true,
      });
      const slot = await repo.save(created);
      await this.syncSlotModalities(slot.id, resolved.ids, manager);
      return slot;
    });

    await this.invalidate();
    return this.get(saved.id);
  }

  /** One insert per day, all-or-nothing. */
  async createBulk(dto: BulkCreateSlotsDto): Promise<EnrichedSlot[]> {
    this.assertTimeOrder(dto.startTime, dto.endTime);
    const days = [...new Set(dto.days)];
    if (!days.length) throw new BadRequestException("Escolhe pelo menos um dia.");
    const resolved = await this.resolveModalities(dto);
    const baseOrder = dto.sortOrder ?? (await nextSortOrder(this.slots, "sortOrder"));

    const ids = await this.dataSource.transaction(async (manager) => {
      const repo = manager.withRepository(this.slots);
      const createdIds: string[] = [];
      for (let i = 0; i < days.length; i++) {
        const slot = await repo.save(
          repo.create({
            day: days[i],
            startTime: dto.startTime.trim(),
            endTime: dto.endTime.trim(),
            modality: resolved.label,
            modalityId: resolved.primaryId,
            level: dto.level ?? null,
            note: dto.note ?? null,
            sortOrder: baseOrder + i,
            published: dto.published ?? true,
          }),
        );
        await this.syncSlotModalities(slot.id, resolved.ids, manager);
        createdIds.push(slot.id);
      }
      return createdIds;
    });

    await this.invalidate();
    const rows = await this.slots.find({ where: { id: In(ids) } });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = ids.map((id) => byId.get(id)!).filter(Boolean);
    return this.enrich(ordered);
  }

  async update(id: string, dto: UpsertSlotDto): Promise<EnrichedSlot> {
    const existing = await this.slots.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    this.assertTimeOrder(dto.startTime, dto.endTime);
    const resolved = await this.resolveModalities(dto);
    const { modalityIds: _ids, modalityId: _mid, ...rest } = dto;

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.withRepository(this.slots);
      Object.assign(
        existing,
        stripUndefined({
          ...rest,
          startTime: dto.startTime.trim(),
          endTime: dto.endTime.trim(),
          modality: resolved.label,
          modalityId: resolved.primaryId,
        }),
      );
      await repo.save(existing);
      await this.syncSlotModalities(id, resolved.ids, manager);
    });

    await this.invalidate();
    return this.get(id);
  }

  async remove(id: string) {
    const existing = await this.slots.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.slots.remove(existing);
    await this.invalidate();
    return { ok: true };
  }

  private assertTimeOrder(start: string, end: string) {
    if (start.trim() >= end.trim()) {
      throw new BadRequestException(SLOT_TIME_ORDER);
    }
  }

  private async resolveModalities(dto: {
    modalityIds?: string[];
    modalityId?: string | null;
    modality?: string;
  }): Promise<{ ids: string[]; primaryId: string | null; label: string }> {
    const hasArray = dto.modalityIds !== undefined;
    let ids: string[];
    if (hasArray) {
      ids = [...new Set((dto.modalityIds ?? []).map((id) => id.trim()).filter(Boolean))];
    } else if (dto.modalityId) {
      ids = [dto.modalityId.trim()];
    } else {
      ids = [];
    }

    if (ids.length) {
      const found = await this.modalities.find({
        where: { id: In(ids), published: true },
        select: ["id", "name", "slug", "order"],
        order: { order: "ASC", name: "ASC" },
      });
      if (found.length !== ids.length) {
        throw new BadRequestException(SLOT_MODALITY_INVALID);
      }
      const byId = new Map(found.map((m) => [m.id, m]));
      const ordered = ids.map((id) => byId.get(id)!);
      const label = formatList(
        ordered.map((m) => m.name),
        { locale: "pt-PT" },
      );
      return { ids, primaryId: ordered[0].id, label };
    }

    const text = (dto.modality ?? "").trim();
    if (!text) throw new BadRequestException(SLOT_FREE_TEXT_REQUIRED);
    return { ids: [], primaryId: null, label: text };
  }

  private async syncSlotModalities(
    slotId: string,
    modalityIds: string[],
    manager: EntityManager,
  ) {
    const repo = manager.withRepository(this.slotModalities);
    await repo.delete({ slotId });
    if (!modalityIds.length) return;
    await repo.save(
      modalityIds.map((modalityId) => repo.create({ slotId, modalityId })),
    );
  }

  private async enrich(slots: TrainingSlot[]): Promise<EnrichedSlot[]> {
    if (!slots.length) return [];
    const map = await this.modalityMap(slots.map((s) => s.id));
    return slots.map((slot) => {
      const modalities = map.get(slot.id) ?? [];
      const label =
        modalities.length > 0
          ? formatList(
              modalities.map((m) => m.name),
              { locale: "pt-PT" },
            )
          : slot.modality;
      const { slotModalities: _sm, modalityRef: _ref, ...rest } = slot;
      return {
        ...rest,
        modality: label,
        modalityIds: modalities.map((m) => m.id),
        modalities,
      };
    });
  }

  private async modalityMap(slotIds: string[]) {
    const map = new Map<string, ModalitySummary[]>();
    if (!slotIds.length) return map;
    const raw = await this.slotModalities
      .createQueryBuilder("tsm")
      .innerJoin("tsm.modality", "mod")
      .select("tsm.slotId", "slotId")
      .addSelect("mod.id", "id")
      .addSelect("mod.name", "name")
      .addSelect("mod.slug", "slug")
      .where("tsm.slotId IN (:...slotIds)", { slotIds })
      .orderBy("mod.order", "ASC")
      .addOrderBy("mod.name", "ASC")
      .getRawMany<{ slotId: string; id: string; name: string; slug: string }>();

    for (const row of raw) {
      const list = map.get(row.slotId) ?? [];
      list.push({ id: row.id, name: row.name, slug: row.slug });
      map.set(row.slotId, list);
    }
    return map;
  }

  /** Attach non-blocking overlap warnings (same day, overlapping time, shared modality). */
  private withOverlapWarnings(slots: EnrichedSlot[]): EnrichedSlot[] {
    return slots.map((slot) => {
      const warnings: string[] = [];
      for (const other of slots) {
        if (other.id === slot.id) continue;
        if (other.day !== slot.day) continue;
        if (!timesOverlap(slot.startTime, slot.endTime, other.startTime, other.endTime)) {
          continue;
        }
        const shared = sharedModalityLabel(slot, other);
        if (!shared) continue;
        warnings.push(
          `Sobreposição com ${other.startTime}–${other.endTime} (${shared}).`,
        );
      }
      return warnings.length ? { ...slot, overlapWarnings: warnings } : slot;
    });
  }

  private async invalidate() {
    await this.redis.del(CACHE_KEY);
  }
}

export function timesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function sharedModalityLabel(a: EnrichedSlot, b: EnrichedSlot): string | null {
  if (a.modalityIds.length && b.modalityIds.length) {
    const setB = new Set(b.modalityIds);
    const shared = a.modalities.filter((m) => setB.has(m.id)).map((m) => m.name);
    if (!shared.length) return null;
    return formatList(shared, { locale: "pt-PT" });
  }
  // Free-text vs free-text: warn when the labels match (case-insensitive).
  if (!a.modalityIds.length && !b.modalityIds.length) {
    if (a.modality.trim().toLowerCase() === b.modality.trim().toLowerCase()) {
      return a.modality;
    }
  }
  return null;
}

/** Exported for unit tests of weekday bulk uniqueness. */
export function uniqueWeekDays(days: WeekDay[]): WeekDay[] {
  return [...new Set(days)];
}
