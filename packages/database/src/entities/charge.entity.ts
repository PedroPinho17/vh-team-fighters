import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  Unique,
  UpdateDateColumn,
} from "typeorm";
import { ChargeStatus, PlanKind } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Member } from "./member.entity";
import { Plan } from "./plan.entity";

@Entity({ name: "Charge" })
@Unique("Charge_memberId_planId_period_key", ["memberId", "planId", "period"])
@Index("Charge_status_dueDate_idx", ["status", "dueDate"])
@Index("Charge_kind_period_idx", ["kind", "period"])
@Index("Charge_memberId_idx", ["memberId"])
@Check("Charge_amountCents_check", `"amountCents" >= 0`)
export class Charge extends BaseIdEntity {
  @Column({ type: "text" })
  memberId!: string;

  // RESTRICT: financial history must never disappear with a member (they are archived as LEFT).
  @ManyToOne(() => Member, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "memberId" })
  member?: Member;

  @Column({ type: "text" })
  planId!: string;

  @ManyToOne(() => Plan, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "planId" })
  plan?: Plan;

  @Column({ type: "enum", enum: PlanKind, enumName: "PlanKind" })
  kind!: PlanKind;

  /** `YYYY-MM` for monthly plans, `YYYY` for annual. */
  @Column({ type: "varchar", length: 10 })
  period!: string;

  @Column({ type: "int" })
  amountCents!: number;

  @Column({ type: "date" })
  dueDate!: string;

  @Column({
    type: "enum",
    enum: ChargeStatus,
    enumName: "ChargeStatus",
    default: ChargeStatus.PENDING,
  })
  status!: ChargeStatus;

  @Column({ type: "text", nullable: true })
  waivedReason!: string | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
