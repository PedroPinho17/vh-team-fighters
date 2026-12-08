import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany } from "typeorm";
import { NotificationAudience, NotificationChannel } from "../enums";
import { BaseIdEntity } from "./base-id";
import { User } from "./user.entity";
import type { NotificationRecipient } from "./notification-recipient.entity";

/**
 * One «Enviar notificação» action: the message template and who it was meant for.
 * Each person's rendered message and delivery state live in NotificationRecipient.
 * The counts are a snapshot taken when it was created (for the history list).
 */
@Entity({ name: "Notification" })
@Index("Notification_createdAt_idx", ["createdAt"])
export class Notification extends BaseIdEntity {
  @Column({ type: "enum", enum: NotificationChannel, enumName: "NotificationChannel" })
  channel!: NotificationChannel;

  @Column({ type: "enum", enum: NotificationAudience, enumName: "NotificationAudience" })
  audienceType!: NotificationAudience;

  /** Audience parameters: { memberIds?, modalityIds?, period? }. */
  @Column({ type: "jsonb", default: () => "'{}'::jsonb" })
  audienceParams!: Record<string, unknown>;

  @Column({ type: "varchar", length: 40 })
  templateKey!: string;

  /** Email subject template (null for WhatsApp only). */
  @Column({ type: "varchar", length: 200, nullable: true })
  subject!: string | null;

  @Column({ type: "text" })
  bodyTemplate!: string;

  @Column({ type: "text", nullable: true })
  createdByUserId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "createdByUserId" })
  createdBy?: User | null;

  @Column({ type: "int", default: 0 })
  emailCount!: number;

  @Column({ type: "int", default: 0 })
  whatsappCount!: number;

  @Column({ type: "int", default: 0 })
  skippedCount!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @OneToMany("NotificationRecipient", "notification")
  recipients?: NotificationRecipient[];
}
