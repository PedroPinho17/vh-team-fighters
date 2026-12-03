import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";
import { BaseIdEntity } from "./base-id";
import { User } from "./user.entity";

@Entity({ name: "account" })
export class Account extends BaseIdEntity {
  @Column({ type: "text" })
  accountId!: string;

  @Column({ type: "text" })
  providerId!: string;

  @Column({ type: "text" })
  userId!: string;

  @ManyToOne(() => User, (user) => user.accounts, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Column({ type: "text", nullable: true })
  accessToken!: string | null;

  @Column({ type: "text", nullable: true })
  refreshToken!: string | null;

  @Column({ type: "text", nullable: true })
  idToken!: string | null;

  @Column({ type: "timestamp", nullable: true })
  accessTokenExpiresAt!: Date | null;

  @Column({ type: "timestamp", nullable: true })
  refreshTokenExpiresAt!: Date | null;

  @Column({ type: "text", nullable: true })
  scope!: string | null;

  @Column({ type: "text", nullable: true })
  password!: string | null;

  @CreateDateColumn({ type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp" })
  updatedAt!: Date;
}
