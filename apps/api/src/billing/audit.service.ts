import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuditLog } from "@vh/database";

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly logs: Repository<AuditLog>,
  ) {}

  async record(input: {
    actorUserId?: string | null;
    actorRole?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown> | null;
  }) {
    return this.logs.save(
      this.logs.create({
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata ?? null,
      }),
    );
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
