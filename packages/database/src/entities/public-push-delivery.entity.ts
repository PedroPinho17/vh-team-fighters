import { Column, CreateDateColumn, Entity, Index } from "typeorm";
import { BaseIdEntity } from "./base-id";

/**
 * One announcement to the public subscribers. The unique (kind, contentId) is what makes an
 * item notify at most once: saving it again, or unpublishing and publishing it again, finds
 * the row and sends nothing.
 */
@Entity({ name: "public_push_delivery" })
@Index("public_push_delivery_kind_contentId_key", ["kind", "contentId"], { unique: true })
export class PublicPushDelivery extends BaseIdEntity {
  /** event | news | association */
  @Column({ type: "varchar", length: 20 })
  kind!: string;

  /** Id of the Event, Post or AssociationPost (no FK: the row outlives a deleted item). */
  @Column({ type: "text" })
  contentId!: string;

  /** Browsers the push service accepted it for. */
  @Column({ type: "int", default: 0 })
  sent!: number;

  /** Browsers it failed for (temporary push-service errors). */
  @Column({ type: "int", default: 0 })
  failed!: number;

  /** Subscriptions removed because the push service said they are gone. */
  @Column({ type: "int", default: 0 })
  removed!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  /** When the sending finished (null while it runs, or if it stopped part-way). */
  @Column({ type: "timestamp", precision: 3, nullable: true })
  finishedAt!: Date | null;
}
