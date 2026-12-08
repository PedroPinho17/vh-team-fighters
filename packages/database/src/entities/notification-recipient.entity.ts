import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";
import { NotificationRecipientChannel, NotificationRecipientStatus } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Member } from "./member.entity";
import { Notification } from "./notification.entity";

/** One person × one channel of a Notification: what they get and how far it went. */
@Entity({ name: "NotificationRecipient" })
@Index("NotificationRecipient_notification_member_channel_key", ["notificationId", "memberId", "channel"], {
  unique: true,
})
@Index("NotificationRecipient_memberId_createdAt_idx", ["memberId", "createdAt"])
export class NotificationRecipient extends BaseIdEntity {
  @Column({ type: "text" })
  notificationId!: string;

  @ManyToOne(() => Notification, (n) => n.recipients, { onDelete: "CASCADE" })
  @JoinColumn({ name: "notificationId" })
  notification?: Notification;

  @Column({ type: "text" })
  memberId!: string;

  @ManyToOne(() => Member, { onDelete: "CASCADE" })
  @JoinColumn({ name: "memberId" })
  member?: Member;

  @Column({
    type: "enum",
    enum: NotificationRecipientChannel,
    enumName: "NotificationRecipientChannel",
  })
  channel!: NotificationRecipientChannel;

  @Column({
    type: "enum",
    enum: NotificationRecipientStatus,
    enumName: "NotificationRecipientStatus",
    default: NotificationRecipientStatus.QUEUED,
  })
  status!: NotificationRecipientStatus;

  /** Email address or E.164 phone used at send time (null when SKIPPED). */
  @Column({ type: "varchar", length: 320, nullable: true })
  destination!: string | null;

  /** Personalised subject (email only). */
  @Column({ type: "varchar", length: 300, nullable: true })
  renderedSubject!: string | null;

  @Column({ type: "text" })
  renderedBody!: string;

  @Column({ type: "text", nullable: true })
  error!: string | null;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  sentAt!: Date | null;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  openedAt!: Date | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
