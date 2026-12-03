import { Check, Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BillingCycle, PlanKind } from "../enums";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "Plan" })
@Index("Plan_kind_active_idx", ["kind", "active"])
@Index("Plan_active_sortOrder_idx", ["active", "sortOrder"])
@Check("Plan_amountCents_check", `"amountCents" >= 0`)
@Check("Plan_dueDay_check", `"dueDay" >= 1 AND "dueDay" <= 28`)
export class Plan extends BaseIdEntity {
  @Column({ type: "varchar", length: 120 })
  name!: string;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "enum", enum: PlanKind, enumName: "PlanKind" })
  kind!: PlanKind;

  @Column({ type: "enum", enum: BillingCycle, enumName: "BillingCycle" })
  billingCycle!: BillingCycle;

  @Column({ type: "int" })
  amountCents!: number;

  /** Day of month for due date (1..28). */
  @Column({ type: "smallint", default: 8 })
  dueDay!: number;

  /** Only TRAINING plans may be public. */
  @Column({ type: "boolean", default: false })
  isPublic!: boolean;

  @Column({ type: "boolean", default: true })
  active!: boolean;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
