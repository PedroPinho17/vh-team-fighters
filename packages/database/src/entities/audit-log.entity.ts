import { Column, CreateDateColumn, Entity, Index } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "AuditLog" })
@Index("AuditLog_entityType_createdAt_idx", ["entityType", "createdAt"])
@Index("AuditLog_action_createdAt_idx", ["action", "createdAt"])
@Index("AuditLog_actorUserId_createdAt_idx", ["actorUserId", "createdAt"])
export class AuditLog extends BaseIdEntity {
  @Column({ type: "varchar", length: 64, nullable: true })
  actorUserId!: string | null;

  @Column({ type: "varchar", length: 32, nullable: true })
  actorRole!: string | null;

  @Column({ type: "varchar", length: 80 })
  action!: string;

  @Column({ type: "varchar", length: 64 })
  entityType!: string;

  @Column({ type: "varchar", length: 64, nullable: true })
  entityId!: string | null;

  @Column({ type: "jsonb", nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
