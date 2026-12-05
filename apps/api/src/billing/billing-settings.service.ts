import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { BillingSettings, Modality, PriceGroup } from "@vh/database";
import { Repository } from "typeorm";
import { assertBillingEnabled } from "./module-access";
import { ModulesService } from "../modules/modules.service";
import { BillingAutomationService } from "./billing-automation.service";
import type {
  PatchModalityPriceGroupDto,
  PatchPriceGroupDto,
  PutBillingSettingsDto,
  UpsertPriceGroupDto,
} from "./billing-settings.dto";

@Injectable()
export class BillingSettingsService {
  constructor(
    @InjectRepository(BillingSettings)
    private readonly settings: Repository<BillingSettings>,
    @InjectRepository(PriceGroup) private readonly priceGroups: Repository<PriceGroup>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(BillingAutomationService) private readonly automation: BillingAutomationService,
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

  async putSettings(dto: PutBillingSettingsDto) {
    await this.assertAdminBilling();
    const row = await this.automation.getSettings();
    row.registrationFeeCents = dto.registrationFeeCents;
    row.chargeRegistrationOnReactivate = dto.chargeRegistrationOnReactivate;
    row.prorateFirstMonth = dto.prorateFirstMonth;
    const saved = await this.settings.save(row);
    return {
      id: saved.id,
      registrationFeeCents: saved.registrationFeeCents,
      chargeRegistrationOnReactivate: saved.chargeRegistrationOnReactivate,
      prorateFirstMonth: saved.prorateFirstMonth,
      updatedAt: saved.updatedAt,
    };
  }

  async listPriceGroups() {
    await this.assertAdminBilling();
    const rows = await this.priceGroups.find({
      order: { sortOrder: "ASC", name: "ASC" },
    });
    return { items: rows };
  }

  async createPriceGroup(dto: UpsertPriceGroupDto) {
    await this.assertAdminBilling();
    const saved = await this.priceGroups.save(
      this.priceGroups.create({
        name: dto.name,
        monthlyPriceCents: dto.monthlyPriceCents,
        addOnPriceCents: dto.addOnPriceCents ?? null,
        sortOrder: dto.sortOrder ?? 0,
        active: dto.active ?? true,
        amountPendingConfirmation: dto.amountPendingConfirmation ?? false,
      }),
    );
    return saved;
  }

  async patchPriceGroup(id: string, dto: PatchPriceGroupDto) {
    await this.assertAdminBilling();
    const row = await this.priceGroups.findOneBy({ id });
    if (!row) throw new NotFoundException("Grupo de preços não encontrado");
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.monthlyPriceCents !== undefined) row.monthlyPriceCents = dto.monthlyPriceCents;
    if (dto.addOnPriceCents !== undefined) row.addOnPriceCents = dto.addOnPriceCents;
    if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
    if (dto.active !== undefined) row.active = dto.active;
    if (dto.amountPendingConfirmation !== undefined) {
      row.amountPendingConfirmation = dto.amountPendingConfirmation;
    }
    return this.priceGroups.save(row);
  }

  async deletePriceGroup(id: string) {
    await this.assertAdminBilling();
    const inUse = await this.modalities.count({ where: { priceGroupId: id } });
    if (inUse > 0) {
      throw new BadRequestException(
        "Este grupo está associado a modalidades. Reatribui-as antes de eliminar.",
      );
    }
    const result = await this.priceGroups.delete({ id });
    if (!result.affected) throw new NotFoundException("Grupo de preços não encontrado");
    return { ok: true };
  }

  async patchModalityPriceGroup(modalityId: string, dto: PatchModalityPriceGroupDto) {
    await this.assertAdminBilling();
    const modality = await this.modalities.findOneBy({ id: modalityId });
    if (!modality) throw new NotFoundException("Modalidade não encontrada");
    if (dto.priceGroupId) {
      const group = await this.priceGroups.findOneBy({ id: dto.priceGroupId });
      if (!group) throw new NotFoundException("Grupo de preços não encontrado");
    }
    modality.priceGroupId = dto.priceGroupId ?? null;
    return this.modalities.save(modality);
  }
}