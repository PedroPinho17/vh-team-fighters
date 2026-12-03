import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "verification" })
export class Verification extends BaseIdEntity {
  @Column({ type: "text" })
  identifier!: string;

  @Column({ type: "text" })
  value!: string;

  @Column({ type: "timestamp" })
  expiresAt!: Date;

  @CreateDateColumn({ type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp" })
  updatedAt!: Date;
}
