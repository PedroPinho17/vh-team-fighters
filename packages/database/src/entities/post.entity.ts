import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "Post" })
@Index("Post_published_publishedAt_idx", ["published", "publishedAt"])
@Index("Post_slug_key", ["slug"], { unique: true })
@Index("Post_slug_idx", ["slug"])
export class Post extends BaseIdEntity {
  @Column({ type: "text" })
  title!: string;

  @Column({ type: "text" })
  slug!: string;

  @Column({ type: "text", nullable: true })
  excerpt!: string | null;

  @Column({ type: "text" })
  body!: string;

  @Column({ type: "text", nullable: true })
  coverKey!: string | null;

  @Column({ type: "boolean", default: false })
  published!: boolean;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  publishedAt!: Date | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
