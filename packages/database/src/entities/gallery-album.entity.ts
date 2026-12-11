import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

/**
 * Photo album of the public gallery. The name is copy (translated as `gallery_album.name`);
 * the slug is a stable key for links and filters, so it does not change on rename.
 */
@Entity({ name: "GalleryAlbum" })
@Index("GalleryAlbum_slug_key", ["slug"], { unique: true })
export class GalleryAlbum extends BaseIdEntity {
  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text" })
  slug!: string;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
