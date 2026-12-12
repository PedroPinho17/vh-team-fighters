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
import { User } from "./user.entity";

@Entity({ name: "session" })
@Index("session_token_key", ["token"], { unique: true })
export class Session extends BaseIdEntity {
  @Column({ type: "timestamp", precision: 3 })
  expiresAt!: Date;

  @Column({ type: "text" })
  token!: string;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @Column({ type: "text", nullable: true })
  ipAddress!: string | null;

  @Column({ type: "text", nullable: true })
  userAgent!: string | null;

  /** How the session was opened: password, second-factor (TOTP / backup code) or passkey. */
  @Column({ type: "text", nullable: true })
  authMethod!: string | null;

  @Column({ type: "text" })
  userId!: string;

  @ManyToOne(() => User, (user) => user.sessions, { onDelete: "CASCADE", onUpdate: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;
}
