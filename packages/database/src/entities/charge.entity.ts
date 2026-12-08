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
import { ChargeKind, ChargeStatus, ChargeWaiverReason } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Member } from "./member.entity";
import { Plan } from "./plan.entity";
import { User } from "./user.entity";

/**
 * Financial charge. Athlete MONTHLY fees come from modalities (planId nullable).
 * Association MEMBERSHIP quotas still reference a Plan.
 * Payment.memberId remains a denormalized copy of Charge.memberId (FK-checked).
 */
@Entity({ name: "Charge" })
@Unique("Charge_memberId_kind_period_key", ["memberId", "kind", "period"])
@Index("Charge_status_dueDate_idx", ["status", "dueDate"])
@Index("Charge_kind_period_idx", ["kind", "period"])
@Index("Charge_memberId_idx", ["memberId"])
@Check("Charge_amountCents_check", `"amountCents" >= 0`)
@Check("Charge_suggestedAmountCents_check", `"suggestedAmountCents" >= 0`)
@Check("Charge_waiverReason_check", `"waiverReason" IS NULL OR "status" = 'WAIVED'`)
export class Charge extends BaseIdEntity {
  @Column({ type: "text" })
  memberId!: string;

  // RESTRICT: financial history must never disappear with a member (they are archived as LEFT).
  @ManyToOne(() => Member, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "memberId" })
  member?: Member;

  /** Nullable for modality-based MONTHLY / REGISTRATION charges. */
  @Column({ type: "text", nullable: true })
  planId!: string | null;

  @ManyToOne(() => Plan, { onDelete: "RESTRICT", nullable: true })
  @JoinColumn({ name: "planId" })
  plan?: Plan | null;

  @Column({ type: "enum", enum: ChargeKind, enumName: "ChargeKind" })
  kind!: ChargeKind;

  /** `YYYY-MM` for monthly, `YYYY` for annual membership, `INSCRICAO` for registration. */
  @Column({ type: "varchar", length: 16 })
  period!: string;

  /** Computed suggestion (modalities / registration fee). */
  @Column({ type: "int" })
  suggestedAmountCents!: number;

  /** Amount owed (equals suggested unless overridden). */
  @Column({ type: "int" })
  amountCents!: number;

  @Column({ type: "boolean", default: false })
  amountOverridden!: boolean;

  @Column({ type: "text", nullable: true })
  overrideReason!: string | null;

  @Column({ type: "text", nullable: true })
  overriddenByUserId!: string | null;

  @ManyToOne(() => User, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "overriddenByUserId" })
  overriddenByUser?: User | null;

  @Column({ type: "date" })
  dueDate!: string;

  @Column({
    type: "enum",
    enum: ChargeStatus,
    enumName: "ChargeStatus",
    default: ChargeStatus.PENDING,
  })
  status!: ChargeStatus;

  /**
   * Set when the first monthly charge was prorated: `"remaining/days"` in the Lisbon month
   * (e.g. `"12/31"`). Recompute multiplies the fresh group total by this ratio.
   */
  @Column({ type: "varchar", length: 16, nullable: true })
  prorationRatio!: string | null;

  /** Free-text note for a WAIVED charge (the waiver note). */
  @Column({ type: "text", nullable: true })
  waivedReason!: string | null;

  /**
   * Set only when WAIVED (CHECK). A WAIVED charge never takes a payment, never counts as
   * revenue, never triggers reminders, and billing never reopens or recreates it.
   */
  @Column({
    type: "enum",
    enum: ChargeWaiverReason,
    enumName: "ChargeWaiverReason",
    nullable: true,
  })
  waiverReason!: ChargeWaiverReason | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
