import { randomUUID } from "node:crypto";
import {
  BeforeInsert,
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";
import type { GraduationCandidateOutcome } from "@vh/shared";
import { GraduationRank } from "./graduation-rank.entity";
import { GraduationSession } from "./graduation-session.entity";
import { Member } from "./member.entity";

/** One summoned athlete inside a graduation session. */
@Entity({ name: "GraduationSessionCandidate" })
@Unique("GraduationSessionCandidate_sessionId_memberId_key", ["sessionId", "memberId"])
@Check(
  "GraduationSessionCandidate_outcome_check",
  `"outcome" IN ('PENDING', 'PASSED', 'FAILED', 'ABSENT')`,
)
export class GraduationSessionCandidate {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: "uuid" })
  sessionId!: string;

  @ManyToOne(() => GraduationSession, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sessionId" })
  session?: GraduationSession;

  @Column({ type: "text" })
  memberId!: string;

  @ManyToOne(() => Member, { onDelete: "CASCADE" })
  @JoinColumn({ name: "memberId" })
  member?: Member;

  @Column({ type: "uuid", nullable: true })
  startingRankId!: string | null;

  @ManyToOne(() => GraduationRank, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "startingRankId" })
  startingRank?: GraduationRank | null;

  @Column({ type: "uuid", nullable: true })
  targetRankId!: string | null;

  @ManyToOne(() => GraduationRank, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "targetRankId" })
  targetRank?: GraduationRank | null;

  @Column({ type: "varchar", length: 20, default: "PENDING" })
  outcome!: GraduationCandidateOutcome;

  @Column({ type: "uuid", nullable: true })
  awardedRankId!: string | null;

  @ManyToOne(() => GraduationRank, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "awardedRankId" })
  awardedRank?: GraduationRank | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ type: "timestamptz", nullable: true })
  decidedAt!: Date | null;

  @CreateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
