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

@Entity({ name: "PersonMilestone" })
@Index("PersonMilestone_personId_idx", ["personId"])
@Index("PersonMilestone_sortOrder_idx", ["sortOrder"])
export class PersonMilestone extends BaseIdEntity {
  @Column({ type: "text" })
  personId!: string;

  @ManyToOne(() => Person, (person) => person.milestones, { onDelete: "CASCADE" })
  @JoinColumn({ name: "personId" })
  person?: Person;

  @Column({ type: "int" })
  year!: number;

  @Column({ type: "text" })
  title!: string;

  @Column({ type: "text", nullable: true })
  detail!: string | null;

  @Column({ type: "boolean", default: false })
  highlight!: boolean;

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
