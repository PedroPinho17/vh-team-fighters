import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";
import { BaseIdEntity } from "./base-id";
import { PriceGroup } from "./price-group.entity";

@Entity({ name: "Modality" })
@Index("Modality_slug_key", ["slug"], { unique: true })
@Index("Modality_priceGroupId_idx", ["priceGroupId"])
export class Modality extends BaseIdEntity {
  @Column({ type: "text" })
  slug!: string;

  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text", nullable: true })
  shortDescription!: string | null;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "text", nullable: true })
  imageUrl!: string | null;

  @Column({ type: "int", default: 0 })
  order!: number;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  /** «Mostrar na página inicial» (at most 3; ordered by `order`). */
  @Column({ type: "boolean", default: false })
  featuredOnHome!: boolean;

  /** Fixed category (MODALITY_CATEGORIES in @vh/shared); null = none («Outras» in the assistant). */
  @Column({ type: "text", nullable: true })
  category!: string | null;

  /** Price group for monthly fee calculation; null → 0 € + admin warning. */
  @Column({ type: "text", nullable: true })
  priceGroupId!: string | null;

  @ManyToOne(() => PriceGroup, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "priceGroupId" })
  priceGroup?: PriceGroup | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
