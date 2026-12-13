import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, IsNull, Repository } from "typeorm";
import {
  GraduationRank,
  GraduationSession,
  GraduationSessionCandidate,
  Member,
  MemberGraduation,
  MemberModality,
  Modality,
  NotificationChannel,
  NotificationAudience,
} from "@vh/database";
import {
  DEFAULT_BELT_PRESET,
  formatCentsAsEuros,
  isHexColor,
  nextRankId,
} from "@vh/shared";
import type { SessionUser } from "../auth/auth.guard";
import { AuditService } from "../billing/audit.service";
import {
  PUBLIC_GRADUATIONS_CACHE_KEY,
  PUBLIC_NAV_CACHE_KEY,
} from "../common/cache-keys";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import { NotificationsService } from "../notifications/notifications.service";
import { RedisService } from "../redis/redis.service";
import type {
  CreateRankDto,
  CreateSessionDto,
  NotifySessionDto,
  RecordSessionResultsDto,
  ReorderRanksDto,
  UpdateRankDto,
  UpdateSessionDto,
  UpsertMemberGraduationDto,
} from "./graduations.dto";

const CACHE_TTL = 120;

export const GRADUATION_MESSAGES = {
  rankNotFound: "Nível de graduação não encontrado.",
  sessionNotFound: "Convocatória não encontrada.",
  modalityRequired: "Indica a modalidade.",
  presetExists: "Esta modalidade já tem uma escala de cintos.",
  invalidColor: "A cor deve ser um código hexadecimal de 6 dígitos.",
  rankWrongModality: "O nível não pertence a esta modalidade.",
  completedLocked: "Esta convocatória já está concluída.",
  deleteOnlyDraft: "Só podes apagar convocatórias em rascunho.",
  emptyMembers: "Escolhe pelo menos um atleta activo nesta modalidade.",
  candidateMissing: "Há atletas que não estão nesta convocatória.",
  rankInUse:
    "Este nível já está associado a atletas ou convocatórias e não pode ser apagado.",
  memberNotFound: "Atleta não encontrado.",
  memberNotEnrolled: "O atleta não está inscrito nesta modalidade.",
  publicationConsentMissing:
    "Falta registar a autorização de publicação deste atleta (ficha do atleta, separador «Privacidade»).",
  rankNotReverted:
    "A graduação actual do atleta não foi revertida porque já tem outro nível (promovido noutra convocatória).",
} as const;

@Injectable()
export class GraduationsService {
  private readonly logger = new Logger(GraduationsService.name);

  constructor(
    @InjectRepository(GraduationRank) private readonly ranks: Repository<GraduationRank>,
    @InjectRepository(MemberGraduation)
    private readonly memberGrads: Repository<MemberGraduation>,
    @InjectRepository(GraduationSession) private readonly sessions: Repository<GraduationSession>,
    @InjectRepository(GraduationSessionCandidate)
    private readonly candidates: Repository<GraduationSessionCandidate>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(MemberModality) private readonly memberMods: Repository<MemberModality>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  // ---------------------------------------------------------------- ranks

  async listRanks(modalityId?: string) {
    if (!modalityId) {
      const rows = await this.ranks.find({ order: { modalityId: "ASC", sortOrder: "ASC" } });
      const byModality = new Map<string, GraduationRank[]>();
      for (const row of rows) {
        const list = byModality.get(row.modalityId) ?? [];
        list.push(row);
        byModality.set(row.modalityId, list);
      }
      return [...byModality.entries()].map(([id, ranks]) => ({ modalityId: id, ranks }));
    }
    return this.ranks.find({
      where: { modalityId },
      order: { sortOrder: "ASC", name: "ASC" },
    });
  }

  async createRank(dto: CreateRankDto, actor: SessionUser) {
    if (!isHexColor(dto.colorHex)) throw new BadRequestException(GRADUATION_MESSAGES.invalidColor);
    let sortOrder = dto.sortOrder;
    if (sortOrder === undefined) {
      const raw = await this.ranks
        .createQueryBuilder("r")
        .select("COALESCE(MAX(r.sortOrder), -1)", "max")
        .where("r.modalityId = :modalityId", { modalityId: dto.modalityId })
        .getRawOne<{ max: string }>();
      sortOrder = Number(raw?.max ?? -1) + 1;
    }
    const saved = await this.ranks.save(
      this.ranks.create({
        modalityId: dto.modalityId,
        name: dto.name.trim(),
        colorHex: dto.colorHex.toUpperCase(),
        sortOrder: Number(sortOrder),
      }),
    );
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_RANK_CREATED",
      entityType: "GraduationRank",
      entityId: saved.id,
      metadata: { modalityId: saved.modalityId, name: saved.name },
    });
    await this.invalidateCaches();
    return saved;
  }

  async applyPreset(modalityId: string, actor: SessionUser) {
    const existing = await this.ranks.count({ where: { modalityId } });
    if (existing > 0) throw new ConflictException(GRADUATION_MESSAGES.presetExists);
    const created = await this.ranks.save(
      DEFAULT_BELT_PRESET.map((belt) =>
        this.ranks.create({
          modalityId,
          name: belt.name,
          colorHex: belt.colorHex,
          sortOrder: belt.sortOrder,
        }),
      ),
    );
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_RANKS_PRESET_CREATED",
      entityType: "GraduationRank",
      entityId: modalityId,
      metadata: { count: created.length },
    });
    await this.invalidateCaches();
    return created;
  }

  async updateRank(id: string, dto: UpdateRankDto, actor: SessionUser) {
    const row = await this.requireRank(id);
    if (dto.name !== undefined) row.name = dto.name.trim();
    if (dto.colorHex !== undefined) {
      if (!isHexColor(dto.colorHex)) throw new BadRequestException(GRADUATION_MESSAGES.invalidColor);
      row.colorHex = dto.colorHex.toUpperCase();
    }
    if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
    const saved = await this.ranks.save(row);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_RANK_UPDATED",
      entityType: "GraduationRank",
      entityId: saved.id,
      metadata: { name: saved.name },
    });
    await this.invalidateCaches();
    return saved;
  }

  async reorderRanks(dto: ReorderRanksDto, actor: SessionUser) {
    const rows = await this.ranks.find({ where: { modalityId: dto.modalityId } });
    if (rows.length !== dto.orderedIds.length) {
      throw new BadRequestException("A lista de níveis está incompleta.");
    }
    const byId = new Map(rows.map((row) => [row.id, row]));
    await this.dataSource.transaction(async (manager) => {
      for (let i = 0; i < dto.orderedIds.length; i += 1) {
        const row = byId.get(dto.orderedIds[i]!);
        if (!row) throw new BadRequestException("Há um nível inválido na lista.");
        row.sortOrder = i;
        await manager.save(row);
      }
    });
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_RANK_UPDATED",
      entityType: "GraduationRank",
      entityId: dto.modalityId,
      metadata: { reordered: dto.orderedIds.length },
    });
    await this.invalidateCaches();
    return this.listRanks(dto.modalityId);
  }

  async deleteRank(id: string, actor: SessionUser) {
    const row = await this.requireRank(id);
    const [memberRefs, startingRefs, targetRefs, awardedRefs] = await Promise.all([
      this.memberGrads.count({ where: { currentRankId: id } }),
      this.candidates.count({ where: { startingRankId: id } }),
      this.candidates.count({ where: { targetRankId: id } }),
      this.candidates.count({ where: { awardedRankId: id } }),
    ]);
    if (memberRefs + startingRefs + targetRefs + awardedRefs > 0) {
      throw new ConflictException(GRADUATION_MESSAGES.rankInUse);
    }
    await this.ranks.remove(row);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_RANK_DELETED",
      entityType: "GraduationRank",
      entityId: id,
      metadata: { modalityId: row.modalityId, name: row.name },
    });
    await this.invalidateCaches();
    return { ok: true as const };
  }

  // -------------------------------------------------------------- members

  async listMembers(modalityId: string, search?: string, rankId?: string) {
    if (!modalityId) throw new BadRequestException(GRADUATION_MESSAGES.modalityRequired);
    const ranks = await this.ranks.find({
      where: { modalityId },
      order: { sortOrder: "ASC" },
    });
    const enrollments = await this.memberMods.find({
      where: { modalityId, endedAt: IsNull() },
      select: ["memberId"],
    });
    const memberIds = enrollments.map((row) => row.memberId);
    if (!memberIds.length) return [];

    const qb = this.members
      .createQueryBuilder("m")
      .where("m.id IN (:...memberIds)", { memberIds })
      .andWhere("m.isAthlete = true")
      .andWhere("m.status = 'ACTIVE'")
      .orderBy("m.fullName", "ASC");
    if (search?.trim()) {
      qb.andWhere("m.fullName ILIKE :q", { q: `%${search.trim()}%` });
    }
    const athletes = await qb.getMany();
    const grads = await this.memberGrads.find({
      where: { modalityId, memberId: In(athletes.map((a) => a.id)) },
    });
    const gradByMember = new Map(grads.map((g) => [g.memberId, g]));
    const rankById = new Map(ranks.map((r) => [r.id, r]));

    const passedCounts = await this.dataSource.query(
      `SELECT c."memberId" AS "memberId", COUNT(*)::int AS count
         FROM "GraduationSessionCandidate" c
         INNER JOIN "GraduationSession" s ON s.id = c."sessionId"
        WHERE s."modalityId" = $1 AND c.outcome = 'PASSED' AND c."memberId" = ANY($2)
        GROUP BY c."memberId"`,
      [modalityId, athletes.map((a) => a.id)],
    );
    const passedByMember = new Map(
      (passedCounts as Array<{ memberId: string; count: number }>).map((row) => [
        row.memberId,
        Number(row.count),
      ]),
    );

    return athletes
      .map((athlete) => {
        const grad = gradByMember.get(athlete.id);
        const currentRankId = grad?.currentRankId ?? null;
        if (rankId === "none" && currentRankId != null) return null;
        if (rankId && rankId !== "none" && currentRankId !== rankId) return null;
        const currentRank = currentRankId ? (rankById.get(currentRankId) ?? null) : null;
        const next = nextRankId(ranks, currentRankId);
        const nextRank = next.targetRankId ? (rankById.get(next.targetRankId) ?? null) : null;
        return {
          memberId: athlete.id,
          fullName: athlete.fullName,
          currentRank: currentRank
            ? { id: currentRank.id, name: currentRank.name, colorHex: currentRank.colorHex, sortOrder: currentRank.sortOrder }
            : null,
          nextRank: nextRank
            ? {
                id: nextRank.id,
                name: nextRank.name,
                colorHex: nextRank.colorHex,
                sortOrder: nextRank.sortOrder,
                alreadyTopRank: next.alreadyTopRank,
              }
            : null,
          promotedAt: grad?.promotedAt ?? null,
          showOnPublicPage: grad?.showOnPublicPage ?? false,
          publicationConsent: athlete.publicationConsentAt != null,
          notes: grad?.notes ?? null,
          passedSessionsCount: passedByMember.get(athlete.id) ?? 0,
        };
      })
      .filter(Boolean);
  }

  async upsertMemberGraduation(memberId: string, dto: UpsertMemberGraduationDto, actor: SessionUser) {
    const member = await this.members.findOneBy({ id: memberId });
    if (!member) throw new NotFoundException(GRADUATION_MESSAGES.memberNotFound);
    const enrolled = await this.memberMods.findOneBy({
      memberId,
      modalityId: dto.modalityId,
      endedAt: IsNull(),
    });
    if (!enrolled) throw new BadRequestException(GRADUATION_MESSAGES.memberNotEnrolled);
    // Showing a graduation on the public site needs the recorded publication consent (RGPD).
    if (dto.showOnPublicPage === true && !member.publicationConsentAt) {
      throw new BadRequestException(GRADUATION_MESSAGES.publicationConsentMissing);
    }
    if (dto.currentRankId) {
      const rank = await this.requireRank(dto.currentRankId);
      if (rank.modalityId !== dto.modalityId) {
        throw new BadRequestException(GRADUATION_MESSAGES.rankWrongModality);
      }
    }
    let row = await this.memberGrads.findOneBy({ memberId, modalityId: dto.modalityId });
    if (!row) {
      row = this.memberGrads.create({
        memberId,
        modalityId: dto.modalityId,
        currentRankId: dto.currentRankId,
        promotedAt: dto.promotedAt ?? null,
        showOnPublicPage: dto.showOnPublicPage ?? false,
        notes: dto.notes ?? null,
      });
    } else {
      row.currentRankId = dto.currentRankId;
      if (dto.promotedAt !== undefined) row.promotedAt = dto.promotedAt;
      if (dto.showOnPublicPage !== undefined) row.showOnPublicPage = dto.showOnPublicPage;
      if (dto.notes !== undefined) row.notes = dto.notes;
    }
    const saved = await this.memberGrads.save(row);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "MEMBER_GRADUATION_UPDATED",
      entityType: "MemberGraduation",
      entityId: saved.id,
      metadata: {
        modalityId: saved.modalityId,
        currentRankId: saved.currentRankId,
        showOnPublicPage: saved.showOnPublicPage,
      },
    });
    await this.invalidateCaches();
    return saved;
  }

  async memberHistory(memberId: string, modalityId: string) {
    const rows = await this.candidates
      .createQueryBuilder("c")
      .innerJoinAndSelect("c.session", "s")
      .leftJoinAndSelect("c.startingRank", "sr")
      .leftJoinAndSelect("c.targetRank", "tr")
      .leftJoinAndSelect("c.awardedRank", "ar")
      .where("c.memberId = :memberId", { memberId })
      .andWhere("s.modalityId = :modalityId", { modalityId })
      .orderBy("s.examDate", "DESC")
      .addOrderBy("c.decidedAt", "DESC")
      .getMany();
    return rows.map((row) => ({
      sessionId: row.sessionId,
      sessionTitle: row.session?.title ?? "",
      examDate: row.session?.examDate ?? null,
      outcome: row.outcome,
      startingRank: row.startingRank
        ? { id: row.startingRank.id, name: row.startingRank.name, colorHex: row.startingRank.colorHex }
        : null,
      targetRank: row.targetRank
        ? { id: row.targetRank.id, name: row.targetRank.name, colorHex: row.targetRank.colorHex }
        : null,
      awardedRank: row.awardedRank
        ? { id: row.awardedRank.id, name: row.awardedRank.name, colorHex: row.awardedRank.colorHex }
        : null,
      notes: row.notes,
      decidedAt: row.decidedAt,
    }));
  }

  // -------------------------------------------------------------- sessions

  async listSessions(modalityId?: string) {
    const where = modalityId ? { modalityId } : {};
    const rows = await this.sessions.find({ where, order: { examDate: "DESC", createdAt: "DESC" } });
    if (!rows.length) return [];
    const counts = await this.dataSource.query(
      `SELECT "sessionId",
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE outcome = 'PASSED')::int AS passed,
              COUNT(*) FILTER (WHERE outcome = 'FAILED')::int AS failed,
              COUNT(*) FILTER (WHERE outcome = 'ABSENT')::int AS absent,
              COUNT(*) FILTER (WHERE outcome = 'PENDING')::int AS pending
         FROM "GraduationSessionCandidate"
        WHERE "sessionId" = ANY($1)
        GROUP BY "sessionId"`,
      [rows.map((r) => r.id)],
    );
    const bySession = new Map(
      (counts as Array<Record<string, number | string>>).map((row) => [String(row.sessionId), row]),
    );
    return rows.map((row) => {
      const c = bySession.get(row.id);
      return {
        ...row,
        candidateCounts: {
          total: Number(c?.total ?? 0),
          passed: Number(c?.passed ?? 0),
          failed: Number(c?.failed ?? 0),
          absent: Number(c?.absent ?? 0),
          pending: Number(c?.pending ?? 0),
        },
      };
    });
  }

  async getSession(id: string) {
    const session = await this.requireSession(id);
    const candidates = await this.candidates.find({
      where: { sessionId: id },
      relations: ["member", "startingRank", "targetRank", "awardedRank"],
      order: { createdAt: "ASC" },
    });
    return {
      ...session,
      candidates: candidates.map((c) => ({
        id: c.id,
        memberId: c.memberId,
        memberName: c.member?.fullName ?? "",
        startingRank: c.startingRank
          ? { id: c.startingRank.id, name: c.startingRank.name, colorHex: c.startingRank.colorHex }
          : null,
        targetRank: c.targetRank
          ? { id: c.targetRank.id, name: c.targetRank.name, colorHex: c.targetRank.colorHex }
          : null,
        awardedRank: c.awardedRank
          ? { id: c.awardedRank.id, name: c.awardedRank.name, colorHex: c.awardedRank.colorHex }
          : null,
        outcome: c.outcome,
        notes: c.notes,
        decidedAt: c.decidedAt,
      })),
    };
  }

  async createSession(dto: CreateSessionDto, actor: SessionUser) {
    const ranks = await this.ranks.find({
      where: { modalityId: dto.modalityId },
      order: { sortOrder: "ASC" },
    });
    const memberIds = [...new Set(dto.memberIds)];
    const athletes = await this.activeAthletesInModality(dto.modalityId, memberIds);
    if (!athletes.length) throw new BadRequestException(GRADUATION_MESSAGES.emptyMembers);

    const grads = await this.memberGrads.find({
      where: { modalityId: dto.modalityId, memberId: In(athletes.map((a) => a.id)) },
    });
    const gradByMember = new Map(grads.map((g) => [g.memberId, g]));

    const saved = await this.dataSource.transaction(async (manager) => {
      const session = await manager.save(
        manager.create(GraduationSession, {
          modalityId: dto.modalityId,
          title: dto.title.trim(),
          examDate: dto.examDate,
          examTime: dto.examTime?.trim() || null,
          location: dto.location?.trim() || null,
          priceCents: dto.priceCents ?? 0,
          notes: dto.notes?.trim() || null,
          status: "DRAFT",
        }),
      );
      const candidateRows = athletes.map((athlete) => {
        const startingRankId = gradByMember.get(athlete.id)?.currentRankId ?? null;
        const next = nextRankId(ranks, startingRankId);
        return manager.create(GraduationSessionCandidate, {
          sessionId: session.id,
          memberId: athlete.id,
          startingRankId,
          targetRankId: next.targetRankId,
          outcome: "PENDING",
        });
      });
      await manager.save(candidateRows);
      return session;
    });

    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_SESSION_CREATED",
      entityType: "GraduationSession",
      entityId: saved.id,
      metadata: { modalityId: saved.modalityId, candidateCount: athletes.length },
    });
    return this.getSession(saved.id);
  }

  async updateSession(id: string, dto: UpdateSessionDto, actor: SessionUser) {
    const session = await this.requireSession(id);
    if (session.status === "COMPLETED") {
      throw new BadRequestException(GRADUATION_MESSAGES.completedLocked);
    }
    if (dto.title !== undefined) session.title = dto.title.trim();
    if (dto.examDate !== undefined) session.examDate = dto.examDate;
    if (dto.examTime !== undefined) session.examTime = dto.examTime?.trim() || null;
    if (dto.location !== undefined) session.location = dto.location?.trim() || null;
    if (dto.priceCents !== undefined) session.priceCents = dto.priceCents;
    if (dto.notes !== undefined) session.notes = dto.notes?.trim() || null;

    await this.dataSource.transaction(async (manager) => {
      await manager.save(session);
      if (dto.memberIds) {
        const ranks = await manager.find(GraduationRank, {
          where: { modalityId: session.modalityId },
          order: { sortOrder: "ASC" },
        });
        const athletes = await this.activeAthletesInModality(session.modalityId, dto.memberIds);
        if (!athletes.length) throw new BadRequestException(GRADUATION_MESSAGES.emptyMembers);
        const grads = await manager.find(MemberGraduation, {
          where: { modalityId: session.modalityId, memberId: In(athletes.map((a) => a.id)) },
        });
        const gradByMember = new Map(grads.map((g) => [g.memberId, g]));
        await manager.delete(GraduationSessionCandidate, { sessionId: id });
        await manager.save(
          athletes.map((athlete) => {
            const startingRankId = gradByMember.get(athlete.id)?.currentRankId ?? null;
            const next = nextRankId(ranks, startingRankId);
            return manager.create(GraduationSessionCandidate, {
              sessionId: id,
              memberId: athlete.id,
              startingRankId,
              targetRankId: next.targetRankId,
              outcome: "PENDING",
            });
          }),
        );
      }
    });

    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_SESSION_UPDATED",
      entityType: "GraduationSession",
      entityId: id,
      metadata: { updated: true },
    });
    return this.getSession(id);
  }

  async deleteSession(id: string, actor: SessionUser) {
    const session = await this.requireSession(id);
    if (session.status !== "DRAFT") {
      throw new BadRequestException(GRADUATION_MESSAGES.deleteOnlyDraft);
    }
    await this.sessions.remove(session);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_SESSION_DELETED",
      entityType: "GraduationSession",
      entityId: id,
      metadata: { deleted: true },
    });
    return { ok: true as const };
  }

  async notifySession(id: string, dto: NotifySessionDto, actor: SessionUser) {
    const session = await this.requireSession(id);
    if (session.status === "COMPLETED") {
      throw new BadRequestException(GRADUATION_MESSAGES.completedLocked);
    }
    const modality = await this.modalities.findOneBy({ id: session.modalityId });
    const candidates = await this.candidates.find({ where: { sessionId: id } });
    if (!candidates.length) throw new BadRequestException(GRADUATION_MESSAGES.emptyMembers);

    const priceLabel =
      session.priceCents > 0 ? formatCentsAsEuros(session.priceCents) : "Gratuito";
    const when = [session.examDate, session.examTime].filter(Boolean).join(" · ");
    const where = session.location?.trim() ? ` Local: ${session.location.trim()}.` : "";
    const subject =
      dto.subject?.trim() ||
      `Convocatória de graduação — ${modality?.name ?? "modalidade"} (${session.examDate})`;
    const message =
      dto.message?.trim() ||
      `Olá {nome},\n\nFoste convocado(a) para a graduação de ${modality?.name ?? "modalidade"} em ${when}.${where} Preço: ${priceLabel}.\n\nCumprimentos,\n{clube}`;

    const channel =
      dto.channel === "EMAIL"
        ? NotificationChannel.EMAIL
        : dto.channel === "WHATSAPP"
          ? NotificationChannel.WHATSAPP
          : NotificationChannel.EMAIL_AND_WHATSAPP;

    const notification = await this.notifications.create(
      {
        channel,
        audience: { type: NotificationAudience.MEMBERS, memberIds: candidates.map((c) => c.memberId) },
        templateKey: "general",
        subject,
        body: message,
      },
      { id: actor.id, role: actor.role },
      { skipBillingGate: true },
    );

    session.notificationId = notification.id;
    session.notifiedAt = new Date();
    if (session.status === "DRAFT") session.status = "NOTIFIED";
    await this.sessions.save(session);

    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_SESSION_NOTIFIED",
      entityType: "GraduationSession",
      entityId: id,
      metadata: {
        channel: dto.channel,
        emailCount: notification.emailCount,
        whatsappCount: notification.whatsappCount,
        skippedCount: notification.skippedCount,
      },
    });

    return {
      session: await this.getSession(id),
      notification: {
        id: notification.id,
        emailCount: notification.emailCount,
        whatsappCount: notification.whatsappCount,
        skippedCount: notification.skippedCount,
        recipients: notification.recipients ?? [],
      },
    };
  }

  async recordResults(id: string, dto: RecordSessionResultsDto, actor: SessionUser) {
    const session = await this.requireSession(id);
    if (session.status === "COMPLETED") {
      throw new BadRequestException(GRADUATION_MESSAGES.completedLocked);
    }

    const ranks = await this.ranks.find({ where: { modalityId: session.modalityId } });
    const rankById = new Map(ranks.map((r) => [r.id, r]));

    const promotedMembers: Array<{
      memberId: string;
      memberName: string;
      newRankName: string;
      colorHex: string;
    }> = [];
    const warnings: string[] = [];

    await this.dataSource.transaction(async (manager) => {
      const locked = await manager
        .getRepository(GraduationSessionCandidate)
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.sessionId = :sessionId", { sessionId: id })
        .getMany();
      const byMember = new Map(locked.map((c) => [c.memberId, c]));

      for (const result of dto.results) {
        const candidate = byMember.get(result.memberId);
        if (!candidate) throw new BadRequestException(GRADUATION_MESSAGES.candidateMissing);
        const previousOutcome = candidate.outcome;
        const previousAwardedRankId = candidate.awardedRankId;
        candidate.outcome = result.outcome;
        candidate.notes = result.notes?.trim() || null;
        candidate.decidedAt = new Date();

        if (result.outcome === "PASSED") {
          const rankToAward = result.awardedRankId ?? candidate.targetRankId;
          if (!rankToAward || !rankById.has(rankToAward)) {
            throw new BadRequestException(GRADUATION_MESSAGES.rankWrongModality);
          }
          if (rankById.get(rankToAward)!.modalityId !== session.modalityId) {
            throw new BadRequestException(GRADUATION_MESSAGES.rankWrongModality);
          }
          candidate.awardedRankId = rankToAward;
          let grad = await manager.findOneBy(MemberGraduation, {
            memberId: candidate.memberId,
            modalityId: session.modalityId,
          });
          const showOnPublicPage = grad?.showOnPublicPage ?? false;
          if (!grad) {
            grad = manager.create(MemberGraduation, {
              memberId: candidate.memberId,
              modalityId: session.modalityId,
              currentRankId: rankToAward,
              promotedAt: session.examDate,
              showOnPublicPage,
              notes: null,
            });
          } else {
            grad.currentRankId = rankToAward;
            grad.promotedAt = session.examDate;
          }
          await manager.save(grad);
          const rank = rankById.get(rankToAward)!;
          const member = await manager.findOneBy(Member, { id: candidate.memberId });
          promotedMembers.push({
            memberId: candidate.memberId,
            memberName: member?.fullName ?? "",
            newRankName: rank.name,
            colorHex: rank.colorHex,
          });
        } else if (previousOutcome === "PASSED") {
          candidate.awardedRankId = null;
          const grad = await manager.findOneBy(MemberGraduation, {
            memberId: candidate.memberId,
            modalityId: session.modalityId,
          });
          if (grad && previousAwardedRankId && grad.currentRankId === previousAwardedRankId) {
            grad.currentRankId = candidate.startingRankId;
            await manager.save(grad);
          } else if (grad && previousAwardedRankId && grad.currentRankId !== previousAwardedRankId) {
            const member = await manager.findOneBy(Member, { id: candidate.memberId });
            warnings.push(
              `${member?.fullName ?? "Atleta"}: ${GRADUATION_MESSAGES.rankNotReverted}`,
            );
          }
        } else {
          candidate.awardedRankId = null;
        }

        await manager.save(candidate);
      }

      if (dto.finalize) {
        session.status = "COMPLETED";
        session.completedAt = new Date();
        await manager.save(session);
      }
    });

    const fresh = await this.candidates.find({ where: { sessionId: id } });
    const counts = {
      passedCount: fresh.filter((c) => c.outcome === "PASSED").length,
      failedCount: fresh.filter((c) => c.outcome === "FAILED").length,
      absentCount: fresh.filter((c) => c.outcome === "ABSENT").length,
      pendingCount: fresh.filter((c) => c.outcome === "PENDING").length,
    };

    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "GRADUATION_SESSION_RESULTS_RECORDED",
      entityType: "GraduationSession",
      entityId: id,
      metadata: { ...counts, finalize: Boolean(dto.finalize), warningCount: warnings.length },
    });
    await this.invalidateCaches();

    return { ...counts, promotedMembers, warnings };
  }

  // ---------------------------------------------------------------- public

  async listPublic() {
    const cached = await cacheGet<unknown>(this.redis, this.logger, PUBLIC_GRADUATIONS_CACHE_KEY);
    if (cached) return cached;

    const rows: Array<{
      modalityId: string;
      modalityName: string;
      modalitySlug: string;
      rankId: string;
      rankName: string;
      colorHex: string;
      sortOrder: number;
      fullName: string;
      promotedAt: string | null;
    }> = await this.dataSource.query(
      `SELECT mod.id AS "modalityId",
              mod.name AS "modalityName",
              mod.slug AS "modalitySlug",
              r.id AS "rankId",
              r.name AS "rankName",
              r."colorHex" AS "colorHex",
              r."sortOrder" AS "sortOrder",
              m."fullName" AS "fullName",
              mg."promotedAt" AS "promotedAt"
         FROM "MemberGraduation" mg
         INNER JOIN "Member" m ON m.id = mg."memberId"
         INNER JOIN "Modality" mod ON mod.id = mg."modalityId"
         INNER JOIN "GraduationRank" r ON r.id = mg."currentRankId"
        WHERE mg."showOnPublicPage" = true
          AND m."publicationConsentAt" IS NOT NULL
          AND mg."currentRankId" IS NOT NULL
          AND m.status = 'ACTIVE'
          AND m."isAthlete" = true
          AND EXISTS (
            SELECT 1
              FROM "MemberModality" mm
             WHERE mm."memberId" = m.id
               AND mm."modalityId" = mg."modalityId"
               AND mm."endedAt" IS NULL
          )
        ORDER BY mod.name ASC, r."sortOrder" DESC, m."fullName" ASC`,
    );

    const byModality = new Map<
      string,
      {
        modalityId: string;
        modalityName: string;
        modalitySlug: string;
        ranks: Map<
          string,
          {
            rankId: string;
            rankName: string;
            colorHex: string;
            sortOrder: number;
            athletes: Array<{ fullName: string; promotedAt: string | null }>;
          }
        >;
      }
    >();

    for (const row of rows) {
      let mod = byModality.get(row.modalityId);
      if (!mod) {
        mod = {
          modalityId: row.modalityId,
          modalityName: row.modalityName,
          modalitySlug: row.modalitySlug,
          ranks: new Map(),
        };
        byModality.set(row.modalityId, mod);
      }
      let rank = mod.ranks.get(row.rankId);
      if (!rank) {
        rank = {
          rankId: row.rankId,
          rankName: row.rankName,
          colorHex: row.colorHex,
          sortOrder: row.sortOrder,
          athletes: [],
        };
        mod.ranks.set(row.rankId, rank);
      }
      rank.athletes.push({ fullName: row.fullName, promotedAt: row.promotedAt });
    }

    const payload = [...byModality.values()].map((mod) => ({
      modalityId: mod.modalityId,
      modalityName: mod.modalityName,
      modalitySlug: mod.modalitySlug,
      ranks: [...mod.ranks.values()].sort((a, b) => b.sortOrder - a.sortOrder),
    }));

    await cacheSet(this.redis, this.logger, PUBLIC_GRADUATIONS_CACHE_KEY, payload, CACHE_TTL);
    return payload;
  }

  // ---------------------------------------------------------------- helpers

  private async requireRank(id: string) {
    const row = await this.ranks.findOneBy({ id });
    if (!row) throw new NotFoundException(GRADUATION_MESSAGES.rankNotFound);
    return row;
  }

  private async requireSession(id: string) {
    const row = await this.sessions.findOneBy({ id });
    if (!row) throw new NotFoundException(GRADUATION_MESSAGES.sessionNotFound);
    return row;
  }

  private async activeAthletesInModality(modalityId: string, memberIds: string[]) {
    const ids = [...new Set(memberIds)];
    if (!ids.length) return [];
    return this.members
      .createQueryBuilder("m")
      .innerJoin(
        MemberModality,
        "mm",
        `mm."memberId" = m.id AND mm."modalityId" = :modalityId AND mm."endedAt" IS NULL`,
        { modalityId },
      )
      .where("m.id IN (:...ids)", { ids })
      .andWhere("m.isAthlete = true")
      .andWhere("m.status = 'ACTIVE'")
      .orderBy("m.fullName", "ASC")
      .getMany();
  }

  private async invalidateCaches() {
    await cacheDel(this.redis, this.logger, PUBLIC_GRADUATIONS_CACHE_KEY, PUBLIC_NAV_CACHE_KEY);
  }
}
