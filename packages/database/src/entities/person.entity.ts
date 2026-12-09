import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";
import { PersonRole } from "../enums";
import { BaseIdEntity } from "./base-id";
import { Modality } from "./modality.entity";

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

  /** «Mostrar na página inicial» (at most 3 per role; ordered by `sortOrder`). */
  @Column({ type: "boolean", default: false })
  featuredOnHome!: boolean;

  /** Main modality shown on the public card (optional). */
  @Column({ type: "text", nullable: true })
  modalityId!: string | null;

  @ManyToOne(() => Modality, { onDelete: "SET NULL", onUpdate: "CASCADE", nullable: true })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
