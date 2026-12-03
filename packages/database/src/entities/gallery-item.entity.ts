import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "GalleryItem" })
@Index("GalleryItem_published_sortOrder_idx", ["published", "sortOrder"])
export class GalleryItem extends BaseIdEntity {
  @Column({ type: "text" })
  imageKey!: string;

  @Column({ type: "text", nullable: true })
  alt!: string | null;

  @Column({ type: "text", nullable: true })
  album!: string | null;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
