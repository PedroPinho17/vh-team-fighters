import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: "ModuleFlag" })
export class ModuleFlag {
  @PrimaryColumn({ type: "text" })
  key!: string;

  @Column({ type: "boolean", default: false })
  enabled!: boolean;

  @Column({ type: "text", nullable: true })
  updatedBy!: string | null;

  @UpdateDateColumn({
    type: "timestamp",
    precision: 3,
    default: () => "CURRENT_TIMESTAMP",
  })
  updatedAt!: Date;
}
