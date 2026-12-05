import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  UpdateDateColumn,
} from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "PriceGroup" })
@Index("PriceGroup_name_key", ["name"], { unique: true })
@Check("PriceGroup_monthlyPriceCents_check", `"monthlyPriceCents" >= 0`)
@Check(
  "PriceGroup_addOnPriceCents_check",
  `"addOnPriceCents" IS NULL OR "addOnPriceCents" >= 0`,
)
export class PriceGroup extends BaseIdEntity {
  @Column({ type: "text" })
  name!: string;

  /** Full monthly price when this is the athlete's most expensive group. */
  @Column({ type: "int" })
  monthlyPriceCents!: number;

  /**
   * Price when this group is an add-on (another group is already the primary).
   * Null = use monthlyPriceCents again.
   */
  @Column({ type: "int", nullable: true })
  addOnPriceCents!: number | null;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @Column({ type: "boolean", default: true })
  active!: boolean;

  /** Shown in admin when the coach still needs to confirm the amount. */
  @Column({ type: "boolean", default: false })
  amountPendingConfirmation!: boolean;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
