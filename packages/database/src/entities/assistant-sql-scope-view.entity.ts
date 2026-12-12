import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";

/**
 * Text-to-SQL allowlist: for one assistant scope (`public` or a backoffice role), whether a
 * view is on and which of its columns. Always read together with the code ceiling
 * (views of the `assistant_admin` / `assistant_public` schemas), so a row can never open
 * more than the ceiling. Edited only by SUPER_ADMIN on «Acessos do assistente».
 */
@Entity({ name: "AssistantSqlScopeView" })
export class AssistantSqlScopeView {
  @PrimaryColumn({ type: "varchar", length: 20 })
  scope!: string;

  @PrimaryColumn({ type: "varchar", length: 64 })
  viewName!: string;

  @Column({ type: "boolean", default: true })
  enabled!: boolean;

  @Column({ type: "text", array: true, default: () => "'{}'" })
  columns!: string[];

  @Column({ type: "text", nullable: true })
  updatedByUserId!: string | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
