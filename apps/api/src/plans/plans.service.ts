import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { FindOperator, In, Repository } from "typeorm";
import { BillingCycle, Charge, Member, Modality, Plan, PlanKind, PriceGroup } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { ModulesService } from "../modules/modules.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import {
  assertBillingEnabled,
  assertKindModule,
  enabledKinds,
  trainingPlansEnabled,
} from "../billing/module-access";

/** One entry of the public price list (same shape from plans or from price groups). */
export type PublicPriceItem = {
  id: string;
  name: string;
  description: string | null;
  billingCycle: BillingCycle;
  amountCents: number;
  sortOrder: number;
};

/** Price groups as the public price list: active, confirmed, priced, with their modalities. */
export function priceGroupsAsPublicList(
  groups: Array<Pick<PriceGroup, "id" | "name" | "monthlyPriceCents" | "sortOrder" | "active" | "amountPendingConfirmation">>,
  modalities: Array<Pick<Modality, "name" | "priceGroupId" | "published" | "order">>,
): PublicPriceItem[] {
  return groups
    .filter((g) => g.active && !g.amountPendingConfirmation && g.monthlyPriceCents > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pt"))
    .map((g) => {
      const names = modalities
        .filter((m) => m.priceGroupId === g.id && m.published !== false)
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "pt"))
        .map((m) => m.name);
      return {
        id: g.id,
        name: g.name,
        description: names.length ? names.join(", ") : null,
        billingCycle: BillingCycle.MONTHLY,
        amountCents: g.monthlyPriceCents,
        sortOrder: g.sortOrder,
      };
    });
}
import { PatchPlanDto, UpsertPlanDto } from "./plans.dto";

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @InjectRepository(PriceGroup) private readonly priceGroups: Repository<PriceGroup>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
  ) {}

  /**
   * Public price list: the public training plans while the «plans» module is on, otherwise
   * the modality price groups (what athletes are actually billed).
   */
  async listPublic(): Promise<PublicPriceItem[]> {
    if (!(await trainingPlansEnabled(this.modules))) {
      const [groups, modalities] = await Promise.all([
        this.priceGroups.find({ where: { active: true } }),
        this.modalities.find({ select: ["name", "priceGroupId", "published", "order"] }),
      ]);
      return priceGroupsAsPublicList(groups, modalities);
    }
    return this.plans.find({
      where: { active: true, isPublic: true, kind: PlanKind.TRAINING },
      order: { sortOrder: "ASC", name: "ASC" },
      select: [
        "id",
        "name",
        "description",
        "billingCycle",
        "amountCents",
        "dueDay",
        "sortOrder",
      ],
    });
  }

  async listAdmin(filters: { kind?: PlanKind; active?: boolean }) {
    const flags = await assertBillingEnabled(this.modules);
    if (filters.kind) await assertKindModule(this.modules, filters.kind);
    // Training plans also need the optional «plans» module.
    const training = await trainingPlansEnabled(this.modules);
    const kinds = enabledKinds(flags).filter((k) => k !== PlanKind.TRAINING || training);
    if (!filters.kind && !kinds.length) return [];
    const where: { kind: PlanKind | FindOperator<PlanKind>; active?: boolean } = {
      // Without a kind filter, only plans of kinds whose module is on.
      kind: filters.kind ?? In(kinds),
    };
    if (filters.active !== undefined) where.active = filters.active;
    return this.plans.find({
      where,
      order: { sortOrder: "ASC", name: "ASC" },
    });
  }

  async getAdmin(id: string) {
    const plan = await this.plans.findOneBy({ id });
    if (!plan) throw new NotFoundException("Plano não encontrado");
    // Same module gating as listAdmin / patch: plans of a disabled kind are not reachable.
    await assertKindModule(this.modules, plan.kind);
    return plan;
  }

  async create(dto: UpsertPlanDto) {
    await assertKindModule(this.modules, dto.kind);
    this.assertPublicRules(dto.kind, dto.isPublic);
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.plans, "sortOrder"));
    const saved = await this.plans.save(
      this.plans.create({
        ...dto,
        dueDay: dto.dueDay ?? 8,
        isPublic: dto.kind === PlanKind.MEMBERSHIP ? false : Boolean(dto.isPublic),
        active: dto.active ?? true,
        sortOrder,
        description: dto.description ?? null,
      }),
    );
    return saved;
  }

  async patch(id: string, dto: PatchPlanDto) {
    const existing = await this.plans.findOneBy({ id });
    if (!existing) throw new NotFoundException("Plano não encontrado");
    await assertKindModule(this.modules, existing.kind);
    const data = stripUndefined(dto);
    if (data.isPublic !== undefined) {
      this.assertPublicRules(existing.kind, data.isPublic);
      if (existing.kind === PlanKind.MEMBERSHIP) data.isPublic = false;
    }
    const saved = await this.plans.save(Object.assign(existing, data));
    await this.translations.enqueueStaleDeeplRefresh("plan", saved.id);
    return saved;
  }

  async remove(id: string) {
    const existing = await this.plans.findOneBy({ id });
    if (!existing) throw new NotFoundException("Plano não encontrado");
    await assertKindModule(this.modules, existing.kind);

    const [chargeCount, memberTraining, memberMembership] = await Promise.all([
      this.charges.count({ where: { planId: id } }),
      this.members.count({ where: { trainingPlanId: id } }),
      this.members.count({ where: { membershipPlanId: id } }),
    ]);
    if (chargeCount > 0 || memberTraining > 0 || memberMembership > 0) {
      existing.active = false;
      existing.isPublic = false;
      return this.plans.save(existing);
    }
    await this.plans.remove(existing);
    // Hard delete only: a plan kept as inactive (it has charges or members) keeps its texts.
    await this.translations.deleteForEntity("plan", id);
    return { ok: true };
  }

  private assertPublicRules(kind: PlanKind, isPublic?: boolean) {
    if (kind === PlanKind.MEMBERSHIP && isPublic) {
      throw new BadRequestException(
        "Planos de sócio (MEMBERSHIP) não podem ser públicos.",
      );
    }
  }
}
