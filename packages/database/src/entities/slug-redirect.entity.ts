import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseIdEntity } from "./base-id";
import { Modality } from "./modality.entity";
import { Post } from "./post.entity";

/**
 * Old public address of a modality or a news post, kept when its slug changes so old
 * links answer with a permanent redirect to the current one. Exactly one target per row;
 * the row goes away with its target (CASCADE).
 */
@Entity({ name: "SlugRedirect" })
@Index("SlugRedirect_modality_oldSlug_key", ["oldSlug"], { unique: true, where: `"modalityId" IS NOT NULL` })
@Index("SlugRedirect_post_oldSlug_key", ["oldSlug"], { unique: true, where: `"postId" IS NOT NULL` })
@Check("SlugRedirect_one_target_check", `num_nonnulls("modalityId", "postId") = 1`)
export class SlugRedirect extends BaseIdEntity {
  @Column({ type: "text" })
  oldSlug!: string;

  @Column({ type: "text", nullable: true })
  modalityId!: string | null;

  @ManyToOne(() => Modality, { onDelete: "CASCADE", nullable: true })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality | null;

  @Column({ type: "text", nullable: true })
  postId!: string | null;

  @ManyToOne(() => Post, { onDelete: "CASCADE", nullable: true })
  @JoinColumn({ name: "postId" })
  post?: Post | null;

  @CreateDateColumn({ type: "timestamp", precision: 3 })
  createdAt!: Date;
}
