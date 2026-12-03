import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { PersonRole } from "../enums";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "Person" })
@Index(["role", "published"])
@Index(["sortOrder"])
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

  @Column({ type: "text", array: true, default: '{}' })
  titles!: string[];

  @Column({ type: "int", default: 0 })
  sortOrder!: number;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  @CreateDateColumn({ type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp" })
  updatedAt!: Date;
}
