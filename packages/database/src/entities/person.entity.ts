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
import { PersonRole, PublicationConsentRole } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Modality } from "./modality.entity";
import type { PersonCredential } from "./person-credential.entity";
import type { PersonMilestone } from "./person-milestone.entity";
import type { PersonModality } from "./person-modality.entity";

@Entity({ name: "Person" })
@Index("Person_role_published_idx", ["role", "published"])
@Index("Person_sortOrder_idx", ["sortOrder"])
@Index("Person_modalityId_idx", ["modalityId"])
export class Person extends BaseIdEntity {
  @Column({ type: "enum", enum: PersonRole, enumName: "PersonRole" })
  role!: PersonRole;

  @Column({ type: "text" })
  name!: string;

  @Column({ type: "text" })
  bio!: string;

  @Column({ type: "text", nullable: true })
  photoKey!: string | null;

  @Column({ type: "double precision", nullable: true })
  weightKg!: number | null;

  @Column({ type: "text", array: true, default: () => "ARRAY[]::text[]" })
  titles!: string[];

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  /** «Autorização para publicação» (RGPD): required for the profile to be public. */
  @Column({ type: "boolean", default: false })
  publicationConsent!: boolean;

  /** When the publication consent (RGPD) was recorded; null = no consent. */
  @Column({ type: "timestamp", precision: 3, nullable: true })
  publicationConsentAt!: Date | null;

  /** Who gave the consent (a pessoa or encarregado de educação). */
  @Column({ type: "varchar", length: 200, nullable: true })
  publicationConsentBy!: string | null;

  /** `SELF` or `GUARDIAN` (required for minors). */
  @Column({ type: "varchar", length: 20, nullable: true })
  publicationConsentRole!: PublicationConsentRole | null;

  /** «Mostrar na página inicial» (at most 3 per role; ordered by `sortOrder`). */
  @Column({ type: "boolean", default: false })
  featuredOnHome!: boolean;

  /**
   * Principal modality (optional). Must be one of the PersonModality rows when set.
   * SET NULL if the modality is removed (join rows use RESTRICT so deletes are blocked while linked).
   */
  @Column({ type: "text", nullable: true })
  modalityId!: string | null;

  /** Object storage key for the coach CV PDF (`cvs/…`). Set only via confirmCv. */
  @Column({ type: "text", nullable: true })
  cvPdfKey!: string | null;

  @Column({ type: "int", nullable: true })
  yearsExperience!: number | null;

  @Column({ type: "text", nullable: true })
  rank!: string | null;

  @Column({ type: "int", nullable: true })
  foundedYear!: number | null;

  @Column({ type: "int", nullable: true })
  championsSinceYear!: number | null;

  @ManyToOne(() => Modality, { onDelete: "SET NULL", onUpdate: "CASCADE", nullable: true })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality | null;

  @OneToMany("PersonModality", "person")
  personModalities?: PersonModality[];

  @OneToMany("PersonMilestone", "person")
  milestones?: PersonMilestone[];

  @OneToMany("PersonCredential", "person")
  credentials?: PersonCredential[];

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
