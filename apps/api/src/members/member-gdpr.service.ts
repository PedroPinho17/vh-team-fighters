import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager, In } from "typeorm";
import {
  Charge,
  Enrollment,
  EnrollmentStatus,
  GraduationSessionCandidate,
  Member,
  MemberGraduation,
  MemberModality,
  MemberStatus,
  NotificationRecipient,
  Payment,
  ReminderLog,
} from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { todayLisbonDateString } from "../billing/billing.utils";
import { assertBillingEnabled } from "../billing/module-access";
import { cacheDel } from "../common/redis-cache";
import { PUBLIC_GRADUATIONS_CACHE_KEY } from "../common/cache-keys";
import { MediaService } from "../media/media.service";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import {
  ANONYMISED_TEXT,
  MEMBER_GDPR_AUDIT_ACTIONS,
  MEMBER_GDPR_MESSAGES,
  anonymisedEmail,
  anonymisedName,
  gdprExportCsv,
  parseExportFormat,
  resolvePublicationConsent,
  scrubAuditMetadata,
  type PublicationConsentInput,
} from "./member-gdpr";
import { HISTORY_MAX_LIMIT } from "./member-history";
import { assertMemberVisible, type MemberActor, MembersService } from "./members.service";

export type GdprExportFile = { filename: string; contentType: string; body: string };

/** Personal-data tools of an athlete (RGPD): access/portability, erasure, consent. */
@Injectable()
export class MemberGdprService {
  private readonly logger = new Logger(MemberGdprService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(MembersService) private readonly members: MembersService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  /** Art. 15 / 20: everything the club holds about the athlete, as JSON or CSV. */
  async export(id: string, rawFormat: string | undefined, actor: MemberActor = {}): Promise<GdprExportFile> {
    const format = parseExportFormat(rawFormat);
    const member = await this.requireVisible(id);
    const m = this.dataSource.manager;
    const [modalities, charges, payments, graduations, candidates, recipients] = await Promise.all([
      m.getRepository(MemberModality).find({
        where: { memberId: id },
        relations: { modality: true },
        order: { startedAt: "ASC" },
      }),
      m.getRepository(Charge).find({ where: { memberId: id }, order: { dueDate: "ASC" } }),
      m.getRepository(Payment).find({ where: { memberId: id }, order: { paidAt: "ASC" } }),
      m.getRepository(MemberGraduation).find({
        where: { memberId: id },
        relations: { modality: true, currentRank: true },
      }),
      m.getRepository(GraduationSessionCandidate).find({
        where: { memberId: id },
        relations: { session: true },
        order: { createdAt: "ASC" },
      }),
      m.getRepository(NotificationRecipient).find({
        where: { memberId: id },
        order: { createdAt: "ASC" },
      }),
    ]);
    const chargeIds = charges.map((c) => c.id);
    const reminders = chargeIds.length
      ? await m.getRepository(ReminderLog).find({
          where: { chargeId: In(chargeIds) },
          order: { sentAt: "ASC" },
        })
      : [];
    const history = await this.members.history(id, HISTORY_MAX_LIMIT);

    const sections = {
      atleta: {
        id: member.id,
        nomeCompleto: member.fullName,
        email: member.email,
        telefone: member.phone,
        nif: member.nif,
        cartaoCidadao: member.citizenCardNumber,
        dataNascimento: member.birthDate,
        morada: member.address,
        encarregadoNome: member.guardianName,
        encarregadoTelefone: member.guardianPhone,
        encarregadoEmail: member.guardianEmail,
        atleta: member.isAthlete,
        socio: member.isMember,
        numeroSocio: member.memberNumber,
        estado: member.status,
        dataEntrada: member.joinedAt,
        notas: member.notes,
        temFotografia: member.photoKey != null,
        autorizacaoPublicacaoEm: member.publicationConsentAt,
        autorizacaoPublicacaoPor: member.publicationConsentBy,
        autorizacaoPublicacaoQuem: member.publicationConsentRole,
        criadoEm: member.createdAt,
        atualizadoEm: member.updatedAt,
      },
      modalidades: modalities.map((row) => ({
        modalidade: row.modality?.name ?? row.modalityId,
        inicio: row.startedAt,
        fim: row.endedAt,
      })),
      cobrancas: charges.map((c) => ({
        id: c.id,
        tipo: c.kind,
        periodo: c.period,
        valorCents: c.amountCents,
        vencimento: c.dueDate,
        estado: c.status,
        motivoAjuste: c.overrideReason,
        motivoDispensa: c.waivedReason,
      })),
      pagamentos: payments.map((p) => ({
        id: p.id,
        cobranca: p.chargeId,
        valorCents: p.amountCents,
        metodo: p.method,
        pagoEm: p.paidAt,
        referencia: p.reference,
        notas: p.notes,
      })),
      graduacoes: graduations.map((g) => ({
        modalidade: g.modality?.name ?? g.modalityId,
        nivel: g.currentRank?.name ?? null,
        promovidoEm: g.promotedAt,
        mostrarNoSite: g.showOnPublicPage,
        notas: g.notes,
      })),
      exames: candidates.map((c) => ({
        data: c.session?.examDate ?? null,
        resultado: c.outcome,
        notas: c.notes,
      })),
      notificacoes: recipients.map((r) => ({
        canal: r.channel,
        estado: r.status,
        destino: r.destination,
        assunto: r.renderedSubject,
        enviadaEm: r.sentAt,
      })),
      lembretes: reminders.map((r) => ({
        tipo: r.type,
        email: r.recipientEmail,
        estado: r.status,
        enviadoEm: r.sentAt,
      })),
      historico: history.items.map((h) => ({
        data: h.timestamp,
        tipo: h.type,
        titulo: h.title,
        detalhe: h.detail ?? null,
      })),
    };

    await this.audit.record({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: MEMBER_GDPR_AUDIT_ACTIONS.EXPORTED,
      entityType: "Member",
      entityId: id,
      metadata: { format },
    });

    const filename = `dados-atleta-${id.slice(0, 8)}.${format}`;
    if (format === "csv") {
      return { filename, contentType: "text/csv; charset=utf-8", body: gdprExportCsv(sections) };
    }
    const body = JSON.stringify(
      { formato: "vh-atleta-rgpd-v1", exportadoEm: new Date().toISOString(), ...sections },
      null,
      2,
    );
    return { filename, contentType: "application/json; charset=utf-8", body };
  }

  /** Records or withdraws the consent to show the athlete's graduations on the site. */
  async setPublicationConsent(id: string, input: PublicationConsentInput, actor: MemberActor = {}) {
    const member = await this.requireVisible(id);
    if (member.anonymisedAt) throw new ConflictException(MEMBER_GDPR_MESSAGES.alreadyAnonymised);
    const fields = resolvePublicationConsent(member, input, todayLisbonDateString());
    await this.dataSource.transaction(async (manager) => {
      await manager.update(Member, { id }, fields);
      // Withdrawn consent: nothing of this athlete stays marked as public.
      if (!input.granted) {
        await manager.update(MemberGraduation, { memberId: id }, { showOnPublicPage: false });
      }
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: input.granted
            ? MEMBER_GDPR_AUDIT_ACTIONS.CONSENT_GRANTED
            : MEMBER_GDPR_AUDIT_ACTIONS.CONSENT_REVOKED,
          entityType: "Member",
          entityId: id,
          // Who consented stays on the athlete row; the audit keeps only the role.
          metadata: { role: fields.publicationConsentRole },
        },
        manager,
      );
    });
    await cacheDel(this.redis, this.logger, PUBLIC_GRADUATIONS_CACHE_KEY);
    return {
      publicationConsentAt: fields.publicationConsentAt,
      publicationConsentBy: fields.publicationConsentBy,
      publicationConsentRole: fields.publicationConsentRole,
    };
  }

  /**
   * Art. 17: the athlete's personal data is removed, the financial history stays (charges
   * and payments are kept for the legal retention period, without free text that could
   * identify the person). Only archived athletes (LEFT) can be anonymised; it cannot be
   * undone. The audit trail loses the athlete's name.
   */
  async anonymise(id: string, confirmName: string | undefined, actor: MemberActor = {}) {
    const flags = await assertBillingEnabled(this.modules);
    const confirm = (confirmName ?? "").trim();
    if (!confirm) throw new BadRequestException(MEMBER_GDPR_MESSAGES.confirmRequired);

    let photoKey: string | null = null;
    const counts = await this.dataSource.transaction(async (manager) => {
      const member = await manager
        .getRepository(Member)
        .createQueryBuilder("m")
        .setLock("pessimistic_write")
        .where("m.id = :id", { id })
        .getOne();
      if (!member) throw new NotFoundException("Membro não encontrado");
      assertMemberVisible(member, flags);
      if (member.anonymisedAt) throw new ConflictException(MEMBER_GDPR_MESSAGES.alreadyAnonymised);
      if (member.status !== MemberStatus.LEFT) {
        throw new ConflictException("Só é possível anonimizar atletas arquivados.");
      }
      if (member.fullName.trim() !== confirm) {
        throw new BadRequestException(MEMBER_GDPR_MESSAGES.confirmMismatch);
      }
      photoKey = member.photoKey;
      const names = [member.fullName, member.guardianName].filter(
        (n): n is string => typeof n === "string" && n.trim().length > 0,
      );
      const result = await this.anonymiseRows(manager, member, names);
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: MEMBER_GDPR_AUDIT_ACTIONS.ANONYMISED,
          entityType: "Member",
          entityId: id,
          metadata: { ...result },
        },
        manager,
      );
      return result;
    });

    await this.media.tryDeleteMemberPhoto(photoKey);
    await cacheDel(this.redis, this.logger, PUBLIC_GRADUATIONS_CACHE_KEY);
    this.logger.log(JSON.stringify({ msg: "member_anonymised", memberId: id, actorUserId: actor.id ?? null }));
    return { ok: true as const, ...counts };
  }

  private async anonymiseRows(manager: EntityManager, member: Member, names: string[]) {
    const id = member.id;
    // The public request that became this athlete holds the same personal data.
    if (member.enrollmentId) {
      await manager.update(Enrollment, { id: member.enrollmentId }, {
        name: "Apagado (RGPD)",
        email: `erased-${member.enrollmentId}@anon.vh.local`,
        phone: null,
        message: null,
        privacyConsent: false,
        consentAt: null,
        status: EnrollmentStatus.HANDLED,
        erasedAt: new Date(),
      });
    }
    await manager.update(Member, { id }, {
      fullName: anonymisedName(id),
      email: null,
      phone: null,
      nif: null,
      birthDate: null,
      guardianName: null,
      guardianPhone: null,
      guardianEmail: null,
      memberNumber: null,
      notes: null,
      photoKey: null,
      address: null,
      citizenCardNumber: null,
      personId: null,
      enrollmentId: null,
      publicationConsentAt: null,
      publicationConsentBy: null,
      publicationConsentRole: null,
      anonymisedAt: new Date(),
    });

    const graduations = await manager.update(
      MemberGraduation,
      { memberId: id },
      { showOnPublicPage: false, notes: null },
    );
    await manager.update(GraduationSessionCandidate, { memberId: id }, { notes: null });

    // Financial history stays; free text that could name the person does not.
    const charges = await manager.find(Charge, { where: { memberId: id }, select: ["id"] });
    const chargeIds = charges.map((c) => c.id);
    await manager
      .createQueryBuilder()
      .update(Charge)
      .set({
        overrideReason: () => `CASE WHEN "overrideReason" IS NULL THEN NULL ELSE '${ANONYMISED_TEXT}' END`,
        waivedReason: () => `CASE WHEN "waivedReason" IS NULL THEN NULL ELSE '${ANONYMISED_TEXT}' END`,
      })
      .where(`"memberId" = :id`, { id })
      .execute();
    const payments = await manager
      .createQueryBuilder()
      .update(Payment)
      .set({ notes: () => `CASE WHEN "notes" IS NULL THEN NULL ELSE '${ANONYMISED_TEXT}' END` })
      .where(`"memberId" = :id`, { id })
      .execute();
    if (chargeIds.length) {
      await manager.update(
        ReminderLog,
        { chargeId: In(chargeIds) },
        { recipientEmail: anonymisedEmail(id), errorMessage: null },
      );
    }
    await manager.update(
      NotificationRecipient,
      { memberId: id },
      { destination: null, renderedSubject: null, renderedBody: ANONYMISED_TEXT, error: null },
    );

    const auditRows = await this.scrubAudit(manager, id, names);
    return {
      charges: chargeIds.length,
      payments: payments.affected ?? 0,
      graduations: graduations.affected ?? 0,
      auditEntries: auditRows,
    };
  }

  /** Removes the athlete's name from every audit entry that mentions them. */
  private async scrubAudit(manager: EntityManager, memberId: string, names: string[]): Promise<number> {
    const params: unknown[] = [memberId, `%${memberId}%`];
    const nameClauses = names.map((name) => {
      params.push(JSON.stringify(name.trim()).slice(1, -1).toLowerCase());
      return `strpos(lower(a.metadata::text), $${params.length}) > 0`;
    });
    const rows: Array<{ id: string; entityType: string; entityId: string | null; metadata: unknown }> =
      await manager.query(
        `SELECT a.id, a."entityType", a."entityId", a.metadata
           FROM "AuditLog" a
          WHERE a.metadata IS NOT NULL
            AND (a."entityId" = $1 OR a.metadata::text LIKE $2${nameClauses.map((c) => ` OR ${c}`).join("")})`,
        params,
      );
    let changed = 0;
    for (const row of rows) {
      const next = scrubAuditMetadata(row.metadata, {
        memberId,
        names,
        ownRow: row.entityType === "Member" && row.entityId === memberId,
      });
      if (JSON.stringify(next) === JSON.stringify(row.metadata)) continue;
      await manager.query(`UPDATE "AuditLog" SET metadata = $2::jsonb WHERE id = $1`, [
        row.id,
        JSON.stringify(next),
      ]);
      changed += 1;
    }
    return changed;
  }

  private async requireVisible(id: string): Promise<Member> {
    const flags = await assertBillingEnabled(this.modules);
    const member = await this.dataSource.manager.findOneBy(Member, { id });
    if (!member) throw new NotFoundException("Membro não encontrado");
    assertMemberVisible(member, flags);
    return member;
  }
}
