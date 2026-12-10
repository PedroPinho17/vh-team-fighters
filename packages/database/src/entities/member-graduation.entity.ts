import { randomUUID } from "node:crypto";
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";
import { GraduationRank } from "./graduation-rank.entity";
import { Member } from "./member.entity";
import { Modality } from "./modality.entity";

/**
 * Current rank of one athlete in one modality.
 * `currentRankId = null` means «Sem graduação».
 */
@Entity({ name: "MemberGraduation" })
@Unique("MemberGraduation_memberId_modalityId_key", ["memberId", "modalityId"])
export class MemberGraduation {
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

  @ManyToOne(() => Modality, { onDelete: "CASCADE" })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality;

  @Column({ type: "uuid", nullable: true })
  currentRankId!: string | null;

  @ManyToOne(() => GraduationRank, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "currentRankId" })
  currentRank?: GraduationRank | null;

  /** Promotion date as YYYY-MM-DD. */
  @Column({ type: "date", nullable: true })
  promotedAt!: string | null;

  @Column({ type: "boolean", default: false })
  showOnPublicPage!: boolean;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @CreateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
