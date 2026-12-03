import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "GalleryItem" })
@Index(["published", "sortOrder"])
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

  @CreateDateColumn({ type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp" })
  updatedAt!: Date;
}
