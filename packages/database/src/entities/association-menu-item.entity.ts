import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";
import { BaseIdEntity } from "./base-id";
import { AssociationMenuCategory } from "./association-menu-category.entity";

/** Dish or drink on the association's digital menu. Deleting its category deletes it (CASCADE). */
@Entity({ name: "AssociationMenuItem" })
@Check("AssociationMenuItem_priceCents_check", `"priceCents" >= 0`)
@Index("AssociationMenuItem_categoryId_sortOrder_idx", ["categoryId", "sortOrder"])
@Index("AssociationMenuItem_available_idx", ["available"])
export class AssociationMenuItem extends BaseIdEntity {
  @Column({ type: "text" })
  categoryId!: string;

  @ManyToOne(() => AssociationMenuCategory, (category) => category.items, {
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  })
  @JoinColumn({ name: "categoryId" })
  category?: AssociationMenuCategory;

  @Column({ type: "varchar", length: 140 })
  name!: string;

  /** Ingredients or a short note (one or two lines). */
  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "int" })
  priceCents!: number;

  /** Media key (`associacao/…`) or a safe URL; null = text-only row. */
  @Column({ type: "text", nullable: true })
  imageUrl!: string | null;

  /** False = «Esgotado» on the public menu (the dish stays listed). */
  @Column({ type: "boolean", default: true })
  available!: boolean;

  @Column({ type: "boolean", default: false })
  featured!: boolean;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
