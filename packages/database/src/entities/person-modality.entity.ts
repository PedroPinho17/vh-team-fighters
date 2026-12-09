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
import { Modality } from "./modality.entity";
import { Person } from "./person.entity";

/**
 * N:N link between a coach/fighter (Person) and a modality.
 * The principal modality stays on Person.modalityId (must be one of these rows when set).
 */
@Entity({ name: "PersonModality" })
@Unique("PersonModality_personId_modalityId_key", ["personId", "modalityId"])
@Index("PersonModality_personId_idx", ["personId"])
@Index("PersonModality_modalityId_idx", ["modalityId"])
export class PersonModality {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: "text" })
  personId!: string;

  @ManyToOne(() => Person, (person) => person.personModalities, { onDelete: "CASCADE" })
  @JoinColumn({ name: "personId" })
  person?: Person;

  @Column({ type: "text" })
  modalityId!: string;

  @ManyToOne(() => Modality, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "modalityId" })
  modality?: Modality;
}
