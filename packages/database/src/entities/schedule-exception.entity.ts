import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { ScheduleExceptionKind } from "../enums";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "ScheduleException" })
@Index("ScheduleException_startDate_idx", ["startDate"])
@Index("ScheduleException_published_dates_idx", ["published", "startDate", "endDate"])
export class ScheduleException extends BaseIdEntity {
  /** Inclusive start of the exception range (`YYYY-MM-DD`). */
  @Column({ type: "date" })
  startDate!: string;

  /** Inclusive end of the exception range (`YYYY-MM-DD`). */
  @Column({ type: "date" })
  endDate!: string;

  @Column({
    type: "enum",
    enum: ScheduleExceptionKind,
    enumName: "ScheduleExceptionKind",
  })
  kind!: ScheduleExceptionKind;

  @Column({ type: "varchar", length: 200 })
  title!: string;

  @Column({ type: "text", nullable: true })
  note!: string | null;

  /** Optional special opening time (`HH:MM`) when `kind === SPECIAL_HOURS`. */
  @Column({ type: "varchar", length: 5, nullable: true })
  specialStartTime!: string | null;

  /** Optional special closing time (`HH:MM`) when `kind === SPECIAL_HOURS`. */
  @Column({ type: "varchar", length: 5, nullable: true })
  specialEndTime!: string | null;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
