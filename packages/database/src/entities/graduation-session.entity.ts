import { randomUUID } from "node:crypto";
import {
  BeforeInsert,
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import type { GraduationSessionStatus } from "@vh/shared";
import { Modality } from "./modality.entity";
import { Notification } from "./notification.entity";
import type { GraduationSessionCandidate } from "./graduation-session-candidate.entity";

/** Call-up exam session for a modality (draft → notified → completed). */
@Entity({ name: "GraduationSession" })
@Check("GraduationSession_priceCents_check", `"priceCents" >= 0`)
@Check(
  "GraduationSession_status_check",
  `"status" IN ('DRAFT', 'NOTIFIED', 'COMPLETED')`,
)
export class GraduationSession {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: "text" })
  modalityId!: string;

  @ManyToOne(() => Modality, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality;

  @Column({ type: "varchar", length: 160 })
  title!: string;

  /** Exam calendar day as YYYY-MM-DD. */
  @Column({ type: "date" })
  examDate!: string;

  @Column({ type: "varchar", length: 10, nullable: true })
  examTime!: string | null;

  @Column({ type: "varchar", length: 200, nullable: true })
  location!: string | null;

  @Column({ type: "int", default: 0 })
  priceCents!: number;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ type: "varchar", length: 20, default: "DRAFT" })
  status!: GraduationSessionStatus;

  @Column({ type: "text", nullable: true })
  notificationId!: string | null;

  @ManyToOne(() => Notification, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "notificationId" })
  notification?: Notification | null;

  @Column({ type: "timestamptz", nullable: true })
  notifiedAt!: Date | null;

  @Column({ type: "timestamptz", nullable: true })
  completedAt!: Date | null;

  @CreateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @OneToMany("GraduationSessionCandidate", "session")
  candidates?: GraduationSessionCandidate[];
}
