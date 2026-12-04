import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

/**
 * One entry of the public navigation menu (CMS-managed). Two levels are used by the
 * public header, but the model is a plain adjacency list (`parentId`).
 *
 * `key` is a stable identifier (e.g. "history") that the API uses to apply module and
 * emptiness rules; `href` is null for parent-only items.
 */
@Entity({ name: "NavItem" })
@Index("NavItem_key_key", ["key"], { unique: true })
@Index("NavItem_parentId_idx", ["parentId"])
@Index("NavItem_parentId_sortOrder_idx", ["parentId", "sortOrder"])
export class NavItem extends BaseIdEntity {
  @Column({ type: "text" })
  key!: string;

  @Column({ type: "text", nullable: true })
  parentId!: string | null;

  @Column({ type: "text", nullable: true })
  href!: string | null;

  /** Portuguese (default) label; other languages come from ContentTranslation (nav_item). */
  @Column({ type: "text" })
  label!: string;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @Column({ type: "boolean", default: true })
  visible!: boolean;

  @Column({ type: "boolean", default: false })
  openInNewTab!: boolean;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
