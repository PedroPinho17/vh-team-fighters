import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { BillingSettings, Modality, PriceGroup } from "@vh/database";
import { DataSource, Repository } from "typeorm";
import { AuditService } from "./audit.service";
import { assertBillingEnabled } from "./module-access";
import { ModulesService } from "../modules/modules.service";
import { BillingAutomationService } from "./billing-automation.service";
import type {
  PatchModalityPriceGroupDto,
  PatchPriceGroupDto,
  PutBillingSettingsDto,
  UpsertPriceGroupDto,
} from "./billing-settings.dto";
import { isUniqueViolation } from "../common/db-errors";

export type BillingActor = { id?: string | null; role?: string | null };

@Injectable()
export class BillingSettingsService {
  constructor(
    @InjectRepository(BillingSettings)
    private readonly settings: Repository<BillingSettings>,
    @InjectRepository(PriceGroup) private readonly priceGroups: Repository<PriceGroup>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(BillingAutomationService) private readonly automation: BillingAutomationService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private async assertAdminBilling(): Promise<void> {
    await assertBillingEnabled(this.modules);
  }

  async getSettings() {
    await this.assertAdminBilling();
    const row = await this.automation.getSettings();
    return {
      id: row.id,
      registrationFeeCents: row.registrationFeeCents,
      chargeRegistrationOnReactivate: row.chargeRegistrationOnReactivate,
      prorateFirstMonth: row.prorateFirstMonth,
      updatedAt: row.updatedAt,
    };
  }

  async putSettings(dto: PutBillingSettingsDto, actor: BillingActor = {}) {
    await this.assertAdminBilling();
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(BillingSettings);
      const row = await this.automation.getSettings(manager);
      const before = {
        registrationFeeCents: row.registrationFeeCents,
        chargeRegistrationOnReactivate: row.chargeRegistrationOnReactivate,
        prorateFirstMonth: row.prorateFirstMonth,
      };
      row.registrationFeeCents = dto.registrationFeeCents;
      row.chargeRegistrationOnReactivate = dto.chargeRegistrationOnReactivate;
      row.prorateFirstMonth = dto.prorateFirstMonth;
      const saved = await repo.save(row);
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "BILLING_SETTINGS_UPDATED",
          entityType: "BillingSettings",
          entityId: saved.id,
          metadata: {
            before,
            after: {
              registrationFeeCents: saved.registrationFeeCents,
              chargeRegistrationOnReactivate: saved.chargeRegistrationOnReactivate,
              prorateFirstMonth: saved.prorateFirstMonth,
            },
          },
        },
        manager,
      );
      return {
        id: saved.id,
        registrationFeeCents: saved.registrationFeeCents,
        chargeRegistrationOnReactivate: saved.chargeRegistrationOnReactivate,
        prorateFirstMonth: saved.prorateFirstMonth,
        updatedAt: saved.updatedAt,
      };
    });
  }

  async listPriceGroups() {
    await this.assertAdminBilling();
    const rows = await this.priceGroups.find({
      order: { sortOrder: "ASC", name: "ASC" },
    });
    return { items: rows };
  }

  async createPriceGroup(dto: UpsertPriceGroupDto, actor: BillingActor = {}) {
    await this.assertAdminBilling();
    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(PriceGroup);
        const saved = await repo.save(
          repo.create({
            name: dto.name,
            monthlyPriceCents: dto.monthlyPriceCents,
            addOnPriceCents: dto.addOnPriceCents ?? null,
            sortOrder: dto.sortOrder ?? 0,
            active: dto.active ?? true,
            amountPendingConfirmation: dto.amountPendingConfirmation ?? false,
          }),
        );
        await this.audit.record(
          {
            actorUserId: actor.id ?? null,
            actorRole: actor.role ?? null,
            action: "PRICE_GROUP_CREATED",
            entityType: "PriceGroup",
            entityId: saved.id,
            metadata: {
              after: {
                name: saved.name,
                monthlyPriceCents: saved.monthlyPriceCents,
                addOnPriceCents: saved.addOnPriceCents,
                amountPendingConfirmation: saved.amountPendingConfirmation,
              },
            },
          },
          manager,
        );
        return saved;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Já existe um grupo com esse nome.");
      }
      throw error;
    }
  }

  async patchPriceGroup(id: string, dto: PatchPriceGroupDto, actor: BillingActor = {}) {
    await this.assertAdminBilling();
    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(PriceGroup);
        const row = await repo.findOneBy({ id });
        if (!row) throw new NotFoundException("Grupo de preços não encontrado");
        const before = {
          name: row.name,
          monthlyPriceCents: row.monthlyPriceCents,
          addOnPriceCents: row.addOnPriceCents,
          sortOrder: row.sortOrder,
          active: row.active,
          amountPendingConfirmation: row.amountPendingConfirmation,
        };
        if (dto.name !== undefined) row.name = dto.name;
        if (dto.monthlyPriceCents !== undefined) row.monthlyPriceCents = dto.monthlyPriceCents;
        if (dto.addOnPriceCents !== undefined) row.addOnPriceCents = dto.addOnPriceCents;
        if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
        if (dto.active !== undefined) row.active = dto.active;
        if (dto.amountPendingConfirmation !== undefined) {
          row.amountPendingConfirmation = dto.amountPendingConfirmation;
        }
        const saved = await repo.save(row);
        const priceChanged =
          dto.monthlyPriceCents !== undefined || dto.addOnPriceCents !== undefined || dto.active !== undefined;
        if (priceChanged) {
          await this.automation.recomputeAthletesForPriceGroup(id, manager);
        }
        await this.audit.record(
          {
            actorUserId: actor.id ?? null,
            actorRole: actor.role ?? null,
            action: "PRICE_GROUP_UPDATED",
            entityType: "PriceGroup",
            entityId: id,
            metadata: {
              before,
              after: {
                name: saved.name,
                monthlyPriceCents: saved.monthlyPriceCents,
                addOnPriceCents: saved.addOnPriceCents,
                sortOrder: saved.sortOrder,
                active: saved.active,
                amountPendingConfirmation: saved.amountPendingConfirmation,
              },
            },
          },
          manager,
        );
        return saved;
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      if (isUniqueViolation(error)) {
        throw new ConflictException("Já existe um grupo com esse nome.");
      }
      throw error;
    }
  }

  async deletePriceGroup(id: string, actor: BillingActor = {}) {
    await this.assertAdminBilling();
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(PriceGroup);
      const row = await repo.findOneBy({ id });
      if (!row) throw new NotFoundException("Grupo de preços não encontrado");
      const inUse = await manager.getRepository(Modality).count({ where: { priceGroupId: id } });
      if (inUse > 0) {
        throw new BadRequestException(
          "Este grupo está associado a modalidades. Reatribui-as antes de eliminar.",
        );
      }
      await repo.delete({ id });
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "PRICE_GROUP_DELETED",
          entityType: "PriceGroup",
          entityId: id,
          metadata: { before: { name: row.name, monthlyPriceCents: row.monthlyPriceCents } },
        },
        manager,
      );
      return { ok: true };
    });
  }

  async patchModalityPriceGroup(
    modalityId: string,
    dto: PatchModalityPriceGroupDto,
    actor: BillingActor = {},
  ) {
    await this.assertAdminBilling();
    return this.dataSource.transaction(async (manager) => {
      const modalityRepo = manager.getRepository(Modality);
      const modality = await modalityRepo.findOneBy({ id: modalityId });
      if (!modality) throw new NotFoundException("Modalidade não encontrada");
      if (dto.priceGroupId) {
        const group = await manager.getRepository(PriceGroup).findOneBy({ id: dto.priceGroupId });
        if (!group) throw new NotFoundException("Grupo de preços não encontrado");
      }
      const before = { priceGroupId: modality.priceGroupId };
      modality.priceGroupId = dto.priceGroupId ?? null;
      const saved = await modalityRepo.save(modality);

      // Recompute athletes on the new group and (if any) the previous one.
      const groupIds = new Set<string>();
      if (before.priceGroupId) groupIds.add(before.priceGroupId);
      if (saved.priceGroupId) groupIds.add(saved.priceGroupId);
      for (const gid of groupIds) {
        await this.automation.recomputeAthletesForPriceGroup(gid, manager);
      }

      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "MODALITY_PRICE_GROUP_UPDATED",
          entityType: "Modality",
          entityId: modalityId,
          metadata: { before, after: { priceGroupId: saved.priceGroupId } },
        },
        manager,
      );
      return saved;
    });
  }
}
