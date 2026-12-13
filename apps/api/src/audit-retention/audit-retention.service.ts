import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { AuditService } from "../billing/audit.service";
import { AUDIT_RETENTION_PURGED_ACTION, resolveAuditRetentionMonths } from "./audit-retention.constants";

/** Deletes audit entries older than the configured retention (RGPD: limited storage). */
@Injectable()
export class AuditRetentionService {
  private readonly logger = new Logger(AuditRetentionService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async purge(months: number = resolveAuditRetentionMonths()): Promise<{ deleted: number; months: number }> {
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `DELETE FROM "AuditLog"
        WHERE "createdAt" < (now() AT TIME ZONE 'UTC') - make_interval(months => $1)
        RETURNING id`,
      [months],
    );
    const deleted = rows.length;
    if (deleted > 0) {
      // The purge itself stays traceable (count and retention only, never the content).
      await this.audit.record({
        action: AUDIT_RETENTION_PURGED_ACTION,
        entityType: "AuditLog",
        metadata: { deleted, months },
      });
      this.logger.log(JSON.stringify({ msg: "audit_log_purged", deleted, months }));
    }
    return { deleted, months };
  }
}
