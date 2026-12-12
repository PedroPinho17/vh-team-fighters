import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  UpdateDateColumn,
} from "typeorm";
import { UserRole } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Account } from "./account.entity";
import { Session } from "./session.entity";
import { Passkey } from "./passkey.entity";

@Entity({ name: "user" })
@Index("user_email_key", ["email"], { unique: true })
export class User extends BaseIdEntity {
  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text" })
  email!: string;

  @Column({ type: "boolean", default: false })
  emailVerified!: boolean;

  @Column({ type: "text", nullable: true })
  image!: string | null;

  @Column({
    type: "enum",
    enum: UserRole,
    enumName: "UserRole",
    default: UserRole.NONE,
  })
  role!: UserRole;

  @Column({ type: "boolean", default: false })
  mustChangePassword!: boolean;

  /** false = account deactivated (cannot use the backoffice). Better Auth has no banned field. */
  @Column({ type: "boolean", default: true })
  active!: boolean;

  /** Set by Better Auth once a TOTP code was verified (`twoFactor` plugin). */
  @Column({ type: "boolean", default: false })
  twoFactorEnabled!: boolean;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @OneToMany(() => Session, (session) => session.user)
  sessions!: Session[];

  @OneToMany(() => Account, (account) => account.user)
  accounts!: Account[];

  @OneToMany(() => Passkey, (passkey) => passkey.user)
  passkeys!: Passkey[];
}
