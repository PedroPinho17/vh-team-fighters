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

  /**
   * Photo of this album chosen as its cover (FK to GalleryItem, ON DELETE SET NULL). Null, or a
   * photo that left the album or is unpublished: the site uses the first published photo.
   */
  @Column({ type: "text", nullable: true })
  coverItemId!: string | null;

  /** One of `@vh/shared` GALLERY_ALBUM_CATEGORIES (CHECK in the migration); null = no pill. */
  @Column({ type: "text", nullable: true })
  category!: string | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
