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
import { Member } from "./member.entity";
import { Modality } from "./modality.entity";

/**
 * N:N enrolment of a member in a modality (Boxe, Kickboxing, …).
 * Ending an enrolment sets `endedAt` instead of deleting the row, so the unique
 * pair can be reactivated later without a second insert.
 */
@Entity({ name: "MemberModality" })
@Unique("MemberModality_memberId_modalityId_key", ["memberId", "modalityId"])
@Index("MemberModality_memberId_idx", ["memberId"])
@Index("MemberModality_modalityId_idx", ["modalityId"])
export class MemberModality {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: "text" })
  memberId!: string;

  @ManyToOne(() => Member, { onDelete: "CASCADE" })
  @JoinColumn({ name: "memberId" })
  member?: Member;

  @Column({ type: "text" })
  modalityId!: string;

  @ManyToOne(() => Modality, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality;

  @Column({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  startedAt!: Date;

  @Column({ type: "timestamptz", nullable: true })
  endedAt!: Date | null;
}
