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
import { GalleryAlbum } from "./gallery-album.entity";

@Entity({ name: "GalleryItem" })
@Index("GalleryItem_published_sortOrder_idx", ["published", "sortOrder"])
@Index("GalleryItem_albumId_idx", ["albumId"])
export class GalleryItem extends BaseIdEntity {
  @Column({ type: "text" })
  imageKey!: string;

  /** Gallery video (`gallery/….mp4|webm`); `imageKey` is then its cover image. */
  @Column({ type: "text", nullable: true })
  videoKey!: string | null;

  @Column({ type: "text", nullable: true })
  alt!: string | null;

  /** Optional album; deleting the album leaves the photo without one (SET NULL). */
  @Column({ type: "text", nullable: true })
  albumId!: string | null;

  @ManyToOne(() => GalleryAlbum, { onDelete: "SET NULL", onUpdate: "CASCADE", nullable: true })
  @JoinColumn({ name: "albumId" })
  album?: GalleryAlbum | null;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
