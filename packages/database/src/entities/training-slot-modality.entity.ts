import { randomUUID } from "node:crypto";
import {
  BeforeInsert,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from "typeorm";
import { Modality } from "./modality.entity";
import { TrainingSlot } from "./training-slot.entity";

/**
 * N:N link between a schedule slot and catalogue modalities.
 * Free-text-only slots have no rows here (`TrainingSlot.modality` holds the label).
 */
@Entity({ name: "TrainingSlotModality" })
@Unique("TrainingSlotModality_slotId_modalityId_key", ["slotId", "modalityId"])
@Index("TrainingSlotModality_slotId_idx", ["slotId"])
@Index("TrainingSlotModality_modalityId_idx", ["modalityId"])
export class TrainingSlotModality {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: "text" })
  slotId!: string;

  @ManyToOne(() => TrainingSlot, (slot) => slot.slotModalities, { onDelete: "CASCADE" })
  @JoinColumn({ name: "slotId" })
  slot?: TrainingSlot;

  @Column({ type: "text" })
  modalityId!: string;

  @ManyToOne(() => Modality, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality;
}
