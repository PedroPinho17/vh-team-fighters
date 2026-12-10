import { randomUUID } from "node:crypto";
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import { Modality } from "./modality.entity";

/** Ordered belt / rank level within one modality scale. */
@Entity({ name: "GraduationRank" })
@Index("GraduationRank_modalityId_sortOrder_idx", ["modalityId", "sortOrder"])
export class GraduationRank {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: "text" })
  modalityId!: string;

  @ManyToOne(() => Modality, { onDelete: "CASCADE" })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality;

  @Column({ type: "varchar", length: 80 })
  name!: string;

  @Column({ type: "varchar", length: 7, default: "#F8FAFC" })
  colorHex!: string;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
