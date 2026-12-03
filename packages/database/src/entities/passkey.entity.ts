import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from "typeorm";
import { BaseIdEntity } from "./base-id";
import { User } from "./user.entity";

@Entity({ name: "passkey" })
export class Passkey extends BaseIdEntity {
  @Column({ type: "text", nullable: true })
  name!: string | null;

  @Column({ type: "text" })
  publicKey!: string;

  @Index()
  @Column({ type: "text" })
  userId!: string;

  @ManyToOne(() => User, (user) => user.passkeys, { onDelete: "CASCADE" })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Column({ type: "text" })
  credentialID!: string;

  @Column({ type: "int" })
  counter!: number;

  @Column({ type: "text" })
  deviceType!: string;

  @Column({ type: "boolean" })
  backedUp!: boolean;

  @Column({ type: "text", nullable: true })
  transports!: string | null;

  @CreateDateColumn({ type: "timestamp", nullable: true })
  createdAt!: Date | null;

  @Column({ type: "text", nullable: true })
  aaguid!: string | null;
}
