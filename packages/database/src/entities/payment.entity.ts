import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from "typeorm";
import { PaymentMethod } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Charge } from "./charge.entity";
import { Member } from "./member.entity";

@Entity({ name: "Payment" })
@Index("Payment_chargeId_idx", ["chargeId"])
@Index("Payment_memberId_paidAt_idx", ["memberId", "paidAt"])
@Check("Payment_amountCents_check", `"amountCents" > 0`)
export class Payment extends BaseIdEntity {
  @Column({ type: "text" })
  chargeId!: string;

  /**
   * TypeORM maps the charge by id only. The database also enforces
   * Payment(chargeId, memberId) → Charge(id, memberId) via Payment_charge_member_fkey
   * (see PaymentChargeMemberFk1765800000000) so memberId cannot drift from the charge.
   */
  @ManyToOne(() => Charge, { onDelete: "CASCADE" })
  @JoinColumn({ name: "chargeId" })
  charge?: Charge;

  @Column({ type: "text" })
  memberId!: string;

  // RESTRICT: financial history must never disappear with a member (they are archived as LEFT).
  @ManyToOne(() => Member, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "memberId" })
  member?: Member;

  @Column({ type: "int" })
  amountCents!: number;

  @Column({ type: "enum", enum: PaymentMethod, enumName: "PaymentMethod" })
  method!: PaymentMethod;

  @Column({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  paidAt!: Date;

  @Column({ type: "varchar", length: 120, nullable: true })
  reference!: string | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ type: "text", nullable: true })
  recordedByUserId!: string | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
