import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, UpdateDateColumn } from "typeorm";
import { EmailTemplateKey } from "../enums";
import { User } from "./user.entity";

/**
 * An edited email. The defaults live in code (@vh/shared EMAIL_TEMPLATE_DEFINITIONS): a row
 * exists only once the email is customised, and «Repor original» deletes it. Blocks are
 * validated JSON (titles, paragraphs, images, buttons, separators, highlight boxes), never
 * raw HTML. Only the optional (payment) emails may be disabled.
 */
@Entity({ name: "EmailTemplate" })
@Check(
  "EmailTemplate_enabled_optional_check",
  `"enabled" OR "key" IN ('payment_receipt', 'payment_receipt_grouped', 'payment_before_due', 'payment_overdue', 'athlete_welcome')`,
)
export class EmailTemplate {
  @PrimaryColumn({ type: "enum", enum: EmailTemplateKey, enumName: "EmailTemplateKey" })
  key!: EmailTemplateKey;

  @Column({ type: "varchar", length: 200 })
  subject!: string;

  @Column({ type: "varchar", length: 200, default: "" })
  preheader!: string;

  @Column({ type: "jsonb" })
  blocks!: Array<Record<string, unknown>>;

  @Column({ type: "text", default: "" })
  signature!: string;

  @Column({ type: "boolean", default: true })
  enabled!: boolean;

  @Column({ type: "text", nullable: true })
  updatedByUserId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "updatedByUserId" })
  updatedBy?: User | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
