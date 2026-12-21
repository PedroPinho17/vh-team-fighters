import { Column, CreateDateColumn, Entity, Index, OneToMany, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";
import type { AssociationMenuItem } from "./association-menu-item.entity";

/**
 * Section of the association bar's digital menu (/associacao/ementa), e.g. «Pratos do dia».
 * The slug is a stable anchor for the public tabs, so it does not change on rename.
 */
@Entity({ name: "AssociationMenuCategory" })
@Index("AssociationMenuCategory_slug_key", ["slug"], { unique: true })
@Index("AssociationMenuCategory_sortOrder_idx", ["sortOrder"])
export class AssociationMenuCategory extends BaseIdEntity {
  @Column({ type: "varchar", length: 80 })
  name!: string;

  /** Short line under the heading («Só às sextas, a partir das 19h30.»). */
  @Column({ type: "varchar", length: 160, nullable: true })
  subtitle!: string | null;

  @Column({ type: "varchar", length: 80 })
  slug!: string;

  /** Compact rows (text and price only), for drinks and desserts. */
  @Column({ type: "boolean", default: false })
  compact!: boolean;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @OneToMany("AssociationMenuItem", "category")
  items?: AssociationMenuItem[];

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
