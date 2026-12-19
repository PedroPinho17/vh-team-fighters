import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { type EntityManager, Repository } from "typeorm";
import { AuditLog } from "@vh/database";

export type AuditInput = {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
};

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly logs: Repository<AuditLog>,
  ) {}

  /**
   * Write an audit row. Pass the transaction's EntityManager for financial mutations so
   * the change and its audit record commit (or roll back) together.
   */
  async record(input: AuditInput, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(AuditLog) : this.logs;
    return repo.save(
      repo.create({
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata ?? null,
      }),
    );
  }

  /**
   * Has the monthly generation for this period already run without failures (daily job or
   * «Gerar mensalidades»)? The daily job then leaves the month alone, so a monthly charge an
   * admin deleted on purpose is not created again the next morning.
   */
  async monthlyGenerationDone(period: string): Promise<boolean> {
    const row = await this.logs
      .createQueryBuilder("a")
      .select("a.id")
      .where("a.action = :action", { action: "CHARGES_GENERATED" })
      .andWhere("a.metadata ->> 'period' = :period", { period })
      .andWhere("a.metadata ->> 'kind' = :kind", { kind: "MONTHLY" })
      .andWhere("COALESCE(a.metadata ->> 'failed', '0') = '0'")
      .getOne();
    return row !== null;
  }

  async list(opts: {
    page: number;
    limit: number;
    entityType?: string;
    action?: string;
    actorUserId?: string;
  }) {
    const qb = this.logs.createQueryBuilder("a").orderBy("a.createdAt", "DESC");
    if (opts.entityType) qb.andWhere("a.entityType = :entityType", { entityType: opts.entityType });
    if (opts.action) qb.andWhere("a.action = :action", { action: opts.action });
    if (opts.actorUserId) {
      qb.andWhere("a.actorUserId = :actorUserId", { actorUserId: opts.actorUserId });
    }
    const take = Math.min(Math.max(opts.limit, 1), 100);
    const skip = (Math.max(opts.page, 1) - 1) * take;
    const [items, total] = await qb.skip(skip).take(take).getManyAndCount();
    return { items, total, page: Math.max(opts.page, 1), limit: take };
  }
}
