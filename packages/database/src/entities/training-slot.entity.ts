import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { WeekDay } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Modality } from "./modality.entity";

@Entity({ name: "TrainingSlot" })
@Index("TrainingSlot_day_published_idx", ["day", "published"])
export class TrainingSlot extends BaseIdEntity {
  @Column({ type: "enum", enum: WeekDay, enumName: "WeekDay" })
  day!: WeekDay;

  @Column({ type: "text" })
  startTime!: string;

  @Column({ type: "text" })
  endTime!: string;

  @Column({ type: "text" })
  modality!: string;

  /**
   * Canonical catalogue link. Prefer this over the legacy `modality` text column
   * (kept short-term for i18n / seed / admin free-text; API resolves the display name).
   */
  @Index("TrainingSlot_modalityId_idx")
  @Column({ type: "text", nullable: true })
  modalityId!: string | null;

  @ManyToOne(() => Modality, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "modalityId" })
  modalityRef?: Modality | null;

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
