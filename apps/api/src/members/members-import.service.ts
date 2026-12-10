import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import ExcelJS from "exceljs";
import { Repository } from "typeorm";
import { Member, MemberStatus, Modality, Plan, PlanKind } from "@vh/database";
import { type AuditInput, AuditService } from "../billing/audit.service";
import { todayLisbonDateString } from "../billing/billing.utils";
import { assertBillingEnabled } from "../billing/module-access";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { ModulesService } from "../modules/modules.service";
import {
  IMPORT_FIELD_LABELS_PT,
  IMPORT_OPTIONS_INVALID,
  IMPORT_TEMPLATE_FILENAME,
  IMPORT_XLSX_TYPE,
  TEMPLATE_HEADERS,
  type CanonicalImportField,
} from "./members-import.constants";
import {
  applyMapping,
  buildParsedAthleteRow,
  parseImportBuffer,
  suggestMapping,
  type ImportLookup,
  type ParsedAthleteRow,
} from "./members-import.parser";
import { normalizeEmailKey, normalizePhoneKey } from "./duplicates";
import { MembersService } from "./members.service";
import type { RegistrationMode, UpsertMemberDto } from "./members.dto";

export type ImportBatchOptions = {
  mapping?: Partial<Record<CanonicalImportField, string | null>>;
  defaultRegistrationMode?: RegistrationMode;
  defaultExemptReason?: string;
  defaultModalityIds?: string[];
  defaultStatus?: MemberStatus;
  duplicatePolicy?: "skip" | "create";
};

export type ImportPreviewRow = {
  rowNumber: number;
  status: "ready" | "duplicate" | "error";
  parsed: {
    fullName: string;
    email?: string;
    phone?: string;
    nif?: string;
    birthDate?: string;
    joinedAt?: string;
    modalityNames: string[];
    memberStatus: MemberStatus;
    monthlyFeeCents?: number;
    registrationMode: RegistrationMode;
    isMember: boolean;
    memberNumber?: string;
  };
  errors: string[];
  duplicateReasons: string[];
};

export type ImportPreviewResult = {
  fileName: string;
  totalRows: number;
  headers: string[];
  suggestedMapping: Record<string, string | null>;
  appliedMapping: Record<string, string | null>;
  counts: { ready: number; duplicate: number; error: number };
  rows: ImportPreviewRow[];
};

export type ImportCommitRowResult = {
  rowNumber: number;
  fullName: string;
  status: "imported" | "skipped" | "error";
  memberId?: string;
  reason?: string;
};

export type ImportCommitResult = {
  totalRows: number;
  importedCount: number;
  skippedDuplicates: number;
  errorCount: number;
  results: ImportCommitRowResult[];
};

@Injectable()
export class MembersImportService {
  private readonly logger = new Logger(MembersImportService.name);

  constructor(
    @Inject(MembersService) private readonly members: MembersService,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(BillingAutomationService) private readonly billingAutomation: BillingAutomationService,
    @Inject(AuditService) private readonly audit: AuditService,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Member) private readonly memberRepo: Repository<Member>,
  ) {}

  async buildTemplate(): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
    const lookup = await this.loadLookup();
    const modalityName = lookup.modalities[0]?.name ?? "Muay Thai";
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "VH Team Fighters";
    const sheet = workbook.addWorksheet("Atletas");
    sheet.addRow([...TEMPLATE_HEADERS]);
    sheet.getRow(1).font = { bold: true };
    sheet.addRow([
      "João Silva (Exemplo)",
      "joao.exemplo@email.pt",
      "912345678",
      "123456789",
      "1998-05-14",
      todayLisbonDateString(),
      modalityName,
      "Ativo",
      "35",
      "Anterior à app",
      "Não",
      "",
      "",
      "",
      "",
      "",
      "",
      "Linha de exemplo — apagar antes de importar",
    ]);
    sheet.columns.forEach((col) => {
      col.width = 18;
    });

    const instructions = workbook.addWorksheet("Instruções");
    instructions.addRow(["Como preencher o modelo"]);
    instructions.getRow(1).font = { bold: true };
    instructions.addRow([]);
    instructions.addRow([
      "Modalidades (escreve o nome exacto; várias separadas por vírgula ou ponto e vírgula):",
    ]);
    instructions.addRow([
      lookup.modalities.length
        ? lookup.modalities.map((m) => m.name).join(", ")
        : "(ainda sem modalidades — cria-as em Modalidades)",
    ]);
    instructions.addRow([]);
    instructions.addRow([
      "Planos de quota (só se Sócio = Sim; módulo de sócios ligado):",
    ]);
    instructions.addRow([
      lookup.membershipPlans.length
        ? lookup.membershipPlans.map((p) => p.name).join(", ")
        : "(nenhum plano de quota activo)",
    ]);
    instructions.addRow([]);
    instructions.addRow(["Estado: Ativo, Pausado, Saiu"]);
    instructions.addRow([
      "Taxa de inscrição: Anterior à app, Cobrar, Isento (Isento precisa de motivo na coluna Motivo da isenção ou nas opções do lote)",
    ]);
    instructions.addRow(["Sócio: Sim, Não"]);
    instructions.addRow(["Datas: AAAA-MM-DD ou DD/MM/AAAA"]);
    instructions.addRow([
      "Mensalidade: número em euros (ex.: 35 ou 35,50). Vazio = preço das modalidades.",
    ]);

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return {
      buffer,
      filename: IMPORT_TEMPLATE_FILENAME,
      contentType: IMPORT_XLSX_TYPE,
    };
  }

  async preview(
    file: { buffer: Buffer; originalname: string },
    options: ImportBatchOptions = {},
  ): Promise<ImportPreviewResult> {
    const table = await parseImportBuffer(file.buffer, file.originalname);
    const suggested = suggestMapping(table.headers);
    const applied = this.mergeMapping(suggested, options.mapping);
    const lookup = await this.loadLookup();
    const defaults = this.normalizeDefaults(options);
    const evaluated = await this.evaluateRows(table.rows, applied, lookup, defaults);

    const counts = { ready: 0, duplicate: 0, error: 0 };
    for (const row of evaluated) counts[row.status] += 1;

    return {
      fileName: file.originalname,
      totalRows: evaluated.length,
      headers: table.headers,
      suggestedMapping: suggested,
      appliedMapping: applied,
      counts,
      rows: evaluated,
    };
  }

  async commit(
    file: { buffer: Buffer; originalname: string },
    options: ImportBatchOptions,
    actor: { id: string; role: string },
  ): Promise<ImportCommitResult> {
    const table = await parseImportBuffer(file.buffer, file.originalname);
    const suggested = suggestMapping(table.headers);
    const applied = this.mergeMapping(suggested, options.mapping);
    const lookup = await this.loadLookup();
    const defaults = this.normalizeDefaults(options);
    const duplicatePolicy = options.duplicatePolicy === "create" ? "create" : "skip";
    const previewRows = await this.evaluateRows(table.rows, applied, lookup, defaults);

    const results: ImportCommitRowResult[] = [];
    let importedCount = 0;
    let skippedDuplicates = 0;
    let errorCount = 0;

    for (const row of previewRows) {
      if (row.status === "error") {
        errorCount += 1;
        results.push({
          rowNumber: row.rowNumber,
          fullName: row.parsed.fullName,
          status: "error",
          reason: row.errors.join(" "),
        });
        continue;
      }
      if (row.status === "duplicate" && duplicatePolicy === "skip") {
        skippedDuplicates += 1;
        results.push({
          rowNumber: row.rowNumber,
          fullName: row.parsed.fullName,
          status: "skipped",
          reason: `Duplicado ignorado (${row.duplicateReasons.join("; ")})`,
        });
        continue;
      }

      const source = table.rows.find((r) => r.rowNumber === row.rowNumber);
      if (!source) continue;
      const values = applyMapping(source.cells, applied);
      const parsed = buildParsedAthleteRow(row.rowNumber, values, lookup, defaults);
      // Re-check pricing with live suggestion
      await this.appendPricingError(parsed, lookup);

      if (parsed.errors.length) {
        errorCount += 1;
        results.push({
          rowNumber: parsed.rowNumber,
          fullName: parsed.fullName,
          status: "error",
          reason: parsed.errors.join(" "),
        });
        continue;
      }

      try {
        const dto = this.toCreateDto(parsed, duplicatePolicy === "create" && row.status === "duplicate");
        const created = await this.members.create(dto, { id: actor.id, role: actor.role });
        importedCount += 1;
        results.push({
          rowNumber: parsed.rowNumber,
          fullName: parsed.fullName,
          status: "imported",
          memberId: created.id,
        });
      } catch (error) {
        errorCount += 1;
        const reason =
          error instanceof ConflictException || error instanceof BadRequestException
            ? this.exceptionMessage(error)
            : error instanceof Error
              ? error.message
              : "Não foi possível criar o atleta.";
        results.push({
          rowNumber: parsed.rowNumber,
          fullName: parsed.fullName,
          status: "error",
          reason,
        });
      }
    }

    await this.safeAudit({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "MEMBERS_IMPORTED",
      entityType: "Member",
      entityId: null,
      metadata: {
        totalRows: previewRows.length,
        importedCount,
        skippedDuplicates,
        errorCount,
        duplicatePolicy,
        defaultRegistrationMode: defaults.defaultRegistrationMode,
      },
    });

    return {
      totalRows: previewRows.length,
      importedCount,
      skippedDuplicates,
      errorCount,
      results,
    };
  }

  parseOptionsJson(raw: string | undefined): ImportBatchOptions {
    if (!raw?.trim()) return {};
    try {
      const parsed = JSON.parse(raw) as ImportBatchOptions;
      if (!parsed || typeof parsed !== "object") throw new Error("bad");
      return parsed;
    } catch {
      throw new BadRequestException(IMPORT_OPTIONS_INVALID);
    }
  }

  private async evaluateRows(
    rows: Array<{ rowNumber: number; cells: Record<string, string> }>,
    mapping: Record<string, string | null>,
    lookup: ImportLookup,
    defaults: ReturnType<MembersImportService["normalizeDefaults"]>,
  ): Promise<ImportPreviewRow[]> {
    const seenEmail = new Map<string, number>();
    const seenPhone = new Map<string, number>();
    const seenMemberNumber = new Map<string, number>();
    const out: ImportPreviewRow[] = [];

    for (const row of rows) {
      const values = applyMapping(row.cells, mapping);
      const parsed = buildParsedAthleteRow(row.rowNumber, values, lookup, defaults);
      await this.appendPricingError(parsed, lookup);

      const duplicateReasons: string[] = [];
      const email = normalizeEmailKey(parsed.email);
      const phone = normalizePhoneKey(parsed.phone);

      if (email) {
        if (seenEmail.has(email)) {
          duplicateReasons.push(`Email repetido na linha ${seenEmail.get(email)}`);
        } else {
          seenEmail.set(email, row.rowNumber);
        }
      }
      if (phone) {
        if (seenPhone.has(phone)) {
          duplicateReasons.push(`Telefone repetido na linha ${seenPhone.get(phone)}`);
        } else {
          seenPhone.set(phone, row.rowNumber);
        }
      }
      if (parsed.memberNumber) {
        const key = parsed.memberNumber.trim().toLowerCase();
        if (seenMemberNumber.has(key)) {
          parsed.errors.push(`N.º de sócio repetido na linha ${seenMemberNumber.get(key)}.`);
        } else {
          seenMemberNumber.set(key, row.rowNumber);
        }
        const existingNumber = await this.memberRepo.findOne({
          where: { memberNumber: parsed.memberNumber },
          select: ["id", "fullName"],
        });
        if (existingNumber) {
          parsed.errors.push("Já existe um sócio com este número.");
        }
      }

      if (email || phone) {
        const matches = await this.members.findDuplicates({
          email: parsed.email ?? null,
          phone: parsed.phone ?? null,
        });
        if (matches.length) {
          duplicateReasons.push(
            matches
              .map((m) => `${m.fullName} (${m.matchedBy.join("/")})`)
              .join(", "),
          );
        }
      }

      let status: ImportPreviewRow["status"] = "ready";
      if (parsed.errors.length) status = "error";
      else if (duplicateReasons.length) status = "duplicate";

      out.push({
        rowNumber: row.rowNumber,
        status,
        parsed: {
          fullName: parsed.fullName,
          email: parsed.email,
          phone: parsed.phone,
          nif: parsed.nif,
          birthDate: parsed.birthDate,
          joinedAt: parsed.joinedAt,
          modalityNames: parsed.modalityNames,
          memberStatus: parsed.memberStatus,
          monthlyFeeCents: parsed.monthlyFeeCents,
          registrationMode: parsed.registrationMode,
          isMember: parsed.isMember,
          memberNumber: parsed.memberNumber,
        },
        errors: parsed.errors,
        duplicateReasons,
      });
    }
    return out;
  }

  private async appendPricingError(parsed: ParsedAthleteRow, lookup: ImportLookup) {
    if (!lookup.paymentsEnabled || parsed.monthlyFeeCents != null || !parsed.modalityIds.length) {
      return;
    }
    const fee = await this.billingAutomation.suggestedMonthlyForModalities(parsed.modalityIds);
    if (fee.suggestedAmountCents <= 0) {
      parsed.errors.push(
        "As modalidades escolhidas não têm preço. Indica uma mensalidade ou define o preço nas modalidades.",
      );
    }
  }

  private toCreateDto(parsed: ParsedAthleteRow, force: boolean): UpsertMemberDto {
    const registration: UpsertMemberDto["registration"] =
      parsed.registrationMode === "EXEMPT"
        ? { mode: "EXEMPT", reason: parsed.exemptReason }
        : parsed.registrationMode === "LEGACY"
          ? { mode: "LEGACY" }
          : { mode: "CHARGE" };

    return {
      fullName: parsed.fullName,
      email: parsed.email ?? null,
      phone: parsed.phone ?? null,
      nif: parsed.nif ?? null,
      birthDate: parsed.birthDate ?? null,
      joinedAt: parsed.joinedAt ?? null,
      guardianName: parsed.guardianName ?? null,
      guardianPhone: parsed.guardianPhone ?? null,
      guardianEmail: parsed.guardianEmail ?? null,
      address: parsed.address ?? null,
      notes: parsed.notes ?? null,
      isAthlete: true,
      isMember: parsed.isMember,
      memberNumber: parsed.memberNumber ?? null,
      membershipPlanId: parsed.membershipPlanId ?? null,
      status: parsed.memberStatus,
      modalityIds: parsed.modalityIds,
      monthlyFeeCents: parsed.monthlyFeeCents ?? null,
      registration,
      force: force || undefined,
    };
  }

  private mergeMapping(
    suggested: Record<CanonicalImportField, string | null>,
    custom?: Partial<Record<CanonicalImportField, string | null>>,
  ): Record<string, string | null> {
    if (!custom) return { ...suggested };
    return { ...suggested, ...custom };
  }

  private normalizeDefaults(options: ImportBatchOptions) {
    const mode = options.defaultRegistrationMode;
    const defaultRegistrationMode: RegistrationMode =
      mode === "CHARGE" || mode === "EXEMPT" || mode === "LEGACY" ? mode : "LEGACY";
    const status = options.defaultStatus;
    const defaultStatus =
      status === MemberStatus.PAUSED || status === MemberStatus.LEFT || status === MemberStatus.ACTIVE
        ? status
        : MemberStatus.ACTIVE;
    return {
      defaultRegistrationMode,
      defaultExemptReason: options.defaultExemptReason?.trim() || undefined,
      defaultModalityIds: Array.isArray(options.defaultModalityIds)
        ? options.defaultModalityIds.filter((id) => typeof id === "string" && id)
        : [],
      defaultStatus,
    };
  }

  private async loadLookup(): Promise<ImportLookup> {
    const flags = await assertBillingEnabled(this.modules);
    const modalities = await this.modalities.find({
      where: { published: true },
      select: ["id", "name", "slug"],
      order: { order: "ASC", name: "ASC" },
    });
    const membershipPlans = flags.membership
      ? await this.plans.find({
          where: { kind: PlanKind.MEMBERSHIP, active: true },
          select: ["id", "name"],
          order: { sortOrder: "ASC", name: "ASC" },
        })
      : [];
    return {
      modalities,
      membershipPlans,
      membershipEnabled: flags.membership,
      paymentsEnabled: flags.payments,
    };
  }

  private exceptionMessage(error: ConflictException | BadRequestException): string {
    const response = error.getResponse();
    if (typeof response === "string") return response;
    if (response && typeof response === "object" && "message" in response) {
      const message = (response as { message: string | string[] }).message;
      return Array.isArray(message) ? message.join(" ") : String(message);
    }
    return error.message;
  }

  private async safeAudit(input: AuditInput) {
    try {
      await this.audit.record(input);
    } catch (error) {
      this.logger.warn(
        `Auditoria de importação não gravada (${error instanceof Error ? error.name : "erro"}).`,
      );
    }
  }
}

/** Exported for UI labels in instructions sheet tests. */
export { IMPORT_FIELD_LABELS_PT };
