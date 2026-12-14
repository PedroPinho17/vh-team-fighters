import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

/**
 * A visitor's browser that asked for notifications on the public site (Web Push, VAPID):
 * new events, news and association nights. No account and no personal data: only what the
 * browser's push service needs, the chosen topics and the site language.
 *
 * Separate from push_subscription (signed-in backoffice users): the same browser may be in
 * both, and each list is managed on its own. A row is removed when the visitor turns every
 * topic off, or when the push service answers 404 / 410 (the subscription is gone).
 */
@Entity({ name: "public_push_subscription" })
@Index("public_push_subscription_endpoint_key", ["endpoint"], { unique: true })
export class PublicPushSubscription extends BaseIdEntity {
  /** Push service URL given by the browser (unique per device and browser profile). */
  @Column({ type: "text" })
  endpoint!: string;

  /** Browser public key (base64url) used to encrypt the payload. */
  @Column({ type: "text" })
  p256dh!: string;

  /** Browser auth secret (base64url). */
  @Column({ type: "text" })
  auth!: string;

  /** New published events (module «events»). */
  @Column({ type: "boolean", default: false })
  events!: boolean;

  /** New published news (module «news»). */
  @Column({ type: "boolean", default: false })
  news!: boolean;

  /** New association posts: nights, menus, activities (module «association»). */
  @Column({ type: "boolean", default: false })
  association!: boolean;

  /** Site language when subscribing (pt, en, es, fr): the language of the notifications. */
  @Column({ type: "varchar", length: 5, default: "pt" })
  locale!: string;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  /** Last time a push was accepted by the push service for this browser. */
  @Column({ type: "timestamp", precision: 3, nullable: true })
  lastUsedAt!: Date | null;
}
