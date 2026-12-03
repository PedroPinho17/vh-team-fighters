import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from "typeorm";
import { ReminderSendStatus, ReminderType } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Charge } from "./charge.entity";
import { Payment } from "./payment.entity";

@Entity({ name: "ReminderLog" })
@Index("ReminderLog_chargeId_type_idx", ["chargeId", "type"])
@Index("ReminderLog_paymentId_type_idx", ["paymentId", "type"])
// Anti-duplicate guarantees (partial unique indexes, same WHERE as the migration).
@Index("ReminderLog_charge_due_sent_key", ["chargeId", "type"], {
  unique: true,
  where: `"type" IN ('BEFORE_DUE', 'OVERDUE') AND "status" = 'SENT'`,
})
@Index("ReminderLog_payment_receipt_sent_key", ["paymentId", "type"], {
  unique: true,
  where: `"type" = 'RECEIPT' AND "status" = 'SENT' AND "paymentId" IS NOT NULL`,
})
export class ReminderLog extends BaseIdEntity {
  @Column({ type: "text" })
  chargeId!: string;

  @ManyToOne(() => Charge, { onDelete: "CASCADE" })
  @JoinColumn({ name: "chargeId" })
  charge?: Charge;

  @Column({ type: "text", nullable: true })
  paymentId!: string | null;

  @ManyToOne(() => Payment, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "paymentId" })
  payment?: Payment | null;

  @Column({ type: "enum", enum: ReminderType, enumName: "ReminderType" })
  type!: ReminderType;

  @Column({ type: "varchar", length: 320 })
  recipientEmail!: string;

  @Column({
    type: "enum",
    enum: ReminderSendStatus,
    enumName: "ReminderSendStatus",
  })
  status!: ReminderSendStatus;

  @Column({ type: "text", nullable: true })
  errorMessage!: string | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  sentAt!: Date;
}
