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

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
