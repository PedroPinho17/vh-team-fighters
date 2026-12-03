import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  UpdateDateColumn,
} from "typeorm";
import { UserRole } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Account } from "./account.entity";
import { Session } from "./session.entity";
import { Passkey } from "./passkey.entity";

@Entity({ name: "user" })
export class User extends BaseIdEntity {
  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text", unique: true })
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

  @CreateDateColumn({ type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp" })
  updatedAt!: Date;

  @OneToMany(() => Session, (session) => session.user)
  sessions!: Session[];

  @OneToMany(() => Account, (account) => account.user)
  accounts!: Account[];

  @OneToMany(() => Passkey, (passkey) => passkey.user)
  passkeys!: Passkey[];
}
