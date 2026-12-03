import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { EnrollmentStatus } from "../enums";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "Enrollment" })
@Index("Enrollment_status_createdAt_idx", ["status", "createdAt"])
export class Enrollment extends BaseIdEntity {
  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text" })
  email!: string;

  @Column({ type: "text", nullable: true })
  phone!: string | null;

  @Column({ type: "text", nullable: true })
  message!: string | null;

  @Column({
    type: "enum",
    enum: EnrollmentStatus,
    enumName: "EnrollmentStatus",
    default: EnrollmentStatus.NEW,
  })
  status!: EnrollmentStatus;

  @Column({ type: "boolean", default: false })
  privacyConsent!: boolean;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  consentAt!: Date | null;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  erasedAt!: Date | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
