import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  UpdateDateColumn,
} from "typeorm";
import { WeekDay } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Modality } from "./modality.entity";
import type { TrainingSlotModality } from "./training-slot-modality.entity";

@Entity({ name: "TrainingSlot" })
@Index("TrainingSlot_day_published_idx", ["day", "published"])
export class TrainingSlot extends BaseIdEntity {
  @Column({ type: "enum", enum: WeekDay, enumName: "WeekDay" })
  day!: WeekDay;

  @Column({ type: "text" })
  startTime!: string;

  @Column({ type: "text" })
  endTime!: string;

  /**
   * Display label: free-text when there is no catalogue link, otherwise kept in sync
   * with the joined modality names (comma-separated for legacy consumers).
   */
  @Column({ type: "text" })
  modality!: string;

  /**
   * First catalogue modality (optional, back-compat). Prefer `slotModalities` / `modalityIds`.
   * SET NULL if the modality is removed (join rows use RESTRICT while linked).
   */
  @Index("TrainingSlot_modalityId_idx")
  @Column({ type: "text", nullable: true })
  modalityId!: string | null;

  @ManyToOne(() => Modality, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "modalityId" })
  modalityRef?: Modality | null;

  @OneToMany("TrainingSlotModality", "slot")
  slotModalities?: TrainingSlotModality[];

  @Column({ type: "text", nullable: true })
  level!: string | null;

  @Column({ type: "text", nullable: true })
  note!: string | null;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
