import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseIdEntity } from "./base-id";
import { User } from "./user.entity";

/**
 * One browser / device of a signed-in backoffice user that accepted «Notificações no
 * dispositivo» (Web Push, VAPID). Only logged-in users have rows; athletes do not sign in.
 * A row is removed when the push service answers 404 / 410 (the subscription is gone).
 */
@Entity({ name: "push_subscription" })
@Index("push_subscription_endpoint_key", ["endpoint"], { unique: true })
export class PushSubscription extends BaseIdEntity {
  @Index("push_subscription_userId_idx")
  @Column({ type: "text" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE", onUpdate: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user?: User;

  /** Push service URL given by the browser (unique per device and browser profile). */
  @Column({ type: "text" })
  endpoint!: string;

  /** Browser public key (base64url) used to encrypt the payload. */
  @Column({ type: "text" })
  p256dh!: string;

  /** Browser auth secret (base64url). */
  @Column({ type: "text" })
  auth!: string;

  /** Shortened User-Agent, only to tell the devices apart in the profile. */
  @Column({ type: "varchar", length: 300, nullable: true })
  userAgent!: string | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  /** Last time a push was accepted by the push service for this device. */
  @Column({ type: "timestamp", precision: 3, nullable: true })
  lastUsedAt!: Date | null;
}
