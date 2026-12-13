import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";
import { MemberStatus, PublicationConsentRole } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Enrollment } from "./enrollment.entity";
import { Person } from "./person.entity";
import { Plan } from "./plan.entity";

@Entity({ name: "Member" })
@Check("Member_athlete_or_member_check", `"isAthlete" = true OR "isMember" = true`)
@Index("Member_status_idx", ["status"])
@Index("Member_isAthlete_status_idx", ["isAthlete", "status"])
@Index("Member_isMember_status_idx", ["isMember", "status"])
@Index("Member_isAthlete_leftAt_idx", ["isAthlete", "leftAt"])
@Check("Member_monthlyFeeCents_check", `"monthlyFeeCents" IS NULL OR "monthlyFeeCents" >= 0`)
export class Member extends BaseIdEntity {
  @Column({ type: "varchar", length: 200 })
  fullName!: string;

  @Column({ type: "varchar", length: 320, nullable: true })
  email!: string | null;

  @Column({ type: "varchar", length: 40, nullable: true })
  phone!: string | null;

  @Column({ type: "varchar", length: 20, nullable: true })
  nif!: string | null;

  @Column({ type: "date", nullable: true })
  birthDate!: string | null;

  @Column({ type: "varchar", length: 200, nullable: true })
  guardianName!: string | null;

  @Column({ type: "varchar", length: 40, nullable: true })
  guardianPhone!: string | null;

  @Column({ type: "varchar", length: 320, nullable: true })
  guardianEmail!: string | null;

  @Column({ type: "boolean", default: false })
  isAthlete!: boolean;

  @Column({ type: "boolean", default: false })
  isMember!: boolean;

  @Index("Member_memberNumber_key", { unique: true })
  @Column({ type: "varchar", length: 40, nullable: true })
  memberNumber!: string | null;

  @Column({
    type: "enum",
    enum: MemberStatus,
    enumName: "MemberStatus",
    default: MemberStatus.ACTIVE,
  })
  status!: MemberStatus;

  /**
   * Optional training plan of an athlete, gated by the «plans» module. With the module on,
   * billing uses its price unless `monthlyFeeCents` is set; with it off the column is
   * ignored (never cleared) and the fee comes from the active modalities.
   */
  @Column({ type: "text", nullable: true })
  trainingPlanId!: string | null;

  /** See `trainingPlanId` (module «plans»). */
  @ManyToOne(() => Plan, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "trainingPlanId" })
  trainingPlan?: Plan | null;

  /**
   * Monthly fee typed by the admin when the modality combination has no defined price.
   * Null = the fee comes from the active modalities' price groups.
   */
  @Column({ type: "int", nullable: true })
  monthlyFeeCents!: number | null;

  @Column({ type: "text", nullable: true })
  membershipPlanId!: string | null;

  @ManyToOne(() => Plan, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "membershipPlanId" })
  membershipPlan?: Plan | null;

  @Index("Member_enrollmentId_key", { unique: true })
  @Column({ type: "text", nullable: true })
  enrollmentId!: string | null;

  @ManyToOne(() => Enrollment, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "enrollmentId" })
  enrollment?: Enrollment | null;

  @Column({ type: "text", nullable: true })
  personId!: string | null;

  @ManyToOne(() => Person, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "personId" })
  person?: Person | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  /** Passport-style photo, stored as a presigned media key (`members/…`). */
  @Column({ type: "text", nullable: true })
  photoKey!: string | null;

  /** Morada. Admin-only; never sent to the assistant or public APIs. */
  @Column({ type: "text", nullable: true })
  address!: string | null;

  /**
   * Optional Cartão de Cidadão. Admin ficha only — never logged, never in list exports
   * (only in the athlete's own RGPD data export),
   * never returned by a public route, never sent to the assistant.
   */
  @Column({ type: "text", nullable: true })
  citizenCardNumber!: string | null;

  @Column({ type: "date", nullable: true })
  joinedAt!: string | null;

  /** Lisbon date the athlete stopped (ACTIVE → PAUSED / LEFT); null while active. */
  @Column({ type: "date", nullable: true })
  leftAt!: string | null;

  /** When the publication consent (RGPD) to show graduations publicly was recorded; null = no consent. */
  @Column({ type: "timestamp", precision: 3, nullable: true })
  publicationConsentAt!: Date | null;

  /** Who gave the consent (o atleta or encarregado de educação). */
  @Column({ type: "varchar", length: 200, nullable: true })
  publicationConsentBy!: string | null;

  /** `SELF` or `GUARDIAN` (required for minors). */
  @Column({ type: "varchar", length: 20, nullable: true })
  publicationConsentRole!: PublicationConsentRole | null;

  /** Set when the athlete was anonymised (RGPD art. 17): no personal data left. */
  @Column({ type: "timestamp", precision: 3, nullable: true })
  anonymisedAt!: Date | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
