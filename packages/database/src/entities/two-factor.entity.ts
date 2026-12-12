import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseIdEntity } from "./base-id";
import { User } from "./user.entity";

/**
 * Better Auth `twoFactor` plugin: TOTP secret and backup codes, both encrypted by Better Auth.
 * Written only by Better Auth; the API reads it for the Super Admin reset.
 */
@Entity({ name: "twoFactor" })
@Index("twoFactor_userId_key", ["userId"], { unique: true })
export class TwoFactor extends BaseIdEntity {
  @Column({ type: "text", select: false })
  secret!: string;

  @Column({ type: "text", select: false })
  backupCodes!: string;

  @Column({ type: "text" })
  userId!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE", onUpdate: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Column({ type: "boolean", default: true })
  verified!: boolean;

  @Column({ type: "int", default: 0 })
  failedVerificationCount!: number;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  lockedUntil!: Date | null;
}
