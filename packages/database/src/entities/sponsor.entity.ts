import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { SponsorTier } from "../enums";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "Sponsor" })
@Index("Sponsor_active_order_idx", ["active", "order"])
@Index("Sponsor_tier_active_idx", ["tier", "active"])
export class Sponsor extends BaseIdEntity {
  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text" })
  logoUrl!: string;

  @Column({ type: "text", nullable: true })
  websiteUrl!: string | null;

  @Column({ type: "enum", enum: SponsorTier, enumName: "SponsorTier" })
  tier!: SponsorTier;

  @Column({ type: "int", default: 0 })
  order!: number;

  @Column({ type: "boolean", default: true })
  active!: boolean;

  /** Backoffice-only (never expose on public APIs). */
  @Column({ type: "int", nullable: true })
  amountCents!: number | null;

  @Column({ type: "text", nullable: true })
  counterpartNotes!: string | null;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  startsAt!: Date | null;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  endsAt!: Date | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
