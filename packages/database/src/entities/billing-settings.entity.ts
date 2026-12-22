import { Check, Column, Entity, UpdateDateColumn } from "typeorm";

/**
 * Singleton billing config (id = "default").
 * EUR values are edited in the UI; stored as cents.
 */
@Entity({ name: "BillingSettings" })
@Check("BillingSettings_registrationFeeCents_check", `"registrationFeeCents" >= 0`)
export class BillingSettings {
  @Column({ type: "text", primary: true, default: "default" })
  id!: string;

  /** Inscrição (one-off). Default 25,00 EUR. */
  @Column({ type: "int", default: 2500 })
  registrationFeeCents!: number;

  /**
   * @deprecated Returning athletes never pay a new registration. Billing no longer reads
   * this flag; the column is dropped in a later migration.
   */
  @Column({ type: "boolean", default: false })
  chargeRegistrationOnReactivate!: boolean;

  /** Proporcional no 1.º mês — default off ("a confirmar"). */
  @Column({ type: "boolean", default: false })
  prorateFirstMonth!: boolean;

  /** «Nome do grupo do WhatsApp» — display only (the admin picks the group inside WhatsApp). */
  @Column({ type: "varchar", length: 120, nullable: true })
  whatsappGroupName!: string | null;

  /** Last day of the month athletes should pay (1–28). Default 8. */
  @Column({ type: "smallint", default: 8 })
  monthlyDueDay!: number;

  /** Lisbon calendar day when the daily job generates monthly charges (1–28). Default 1. */
  @Column({ type: "smallint", default: 1 })
  monthlyGenerateDay!: number;

  /** Extra days after due date before a charge is marked overdue (0–15). */
  @Column({ type: "smallint", default: 0 })
  graceDaysBeforeOverdue!: number;

  /** Days before due date to send the ahead-of-time reminder (0–15). Default 3. */
  @Column({ type: "smallint", default: 3 })
  daysBeforeDueReminder!: number;

  /** Days after overdue (due + grace) before sending the overdue reminder (0–30). Default 1. */
  @Column({ type: "smallint", default: 1 })
  daysAfterOverdueReminder!: number;

  /** Daily time (HH:MM, Europe/Lisbon) when the automatic payment emails go out. Default 09:00. */
  @Column({ type: "varchar", length: 5, default: "09:00" })
  reminderSendTime!: string;

  /** Optional IBAN / MB WAY / notes appended to payment reminder emails. */
  @Column({ type: "text", nullable: true })
  paymentInstructions!: string | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
