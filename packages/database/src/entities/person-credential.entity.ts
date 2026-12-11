import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  UpdateDateColumn,
} from "typeorm";
import { BaseIdEntity } from "./base-id";
import { Person } from "./person.entity";

@Entity({ name: "PersonCredential" })
@Index("PersonCredential_personId_idx", ["personId"])
@Index("PersonCredential_sortOrder_idx", ["sortOrder"])
export class PersonCredential extends BaseIdEntity {
  @Column({ type: "text" })
  personId!: string;

  @ManyToOne(() => Person, (person) => person.credentials, { onDelete: "CASCADE" })
  @JoinColumn({ name: "personId" })
  person?: Person;

  @Column({ type: "text" })
  title!: string;

  @Column({ type: "text", nullable: true })
  issuer!: string | null;

  @Column({ type: "int", nullable: true })
  year!: number | null;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
