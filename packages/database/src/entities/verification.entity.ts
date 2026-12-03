import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "verification" })
export class Verification extends BaseIdEntity {
  @Column({ type: "text" })
  identifier!: string;

  @Column({ type: "text" })
  value!: string;

  @Column({ type: "timestamp", precision: 3 })
  expiresAt!: Date;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
