import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "Event" })
@Index(["date"])
@Index(["published"])
export class Event extends BaseIdEntity {
  @Column({ type: "text" })
  title!: string;

  @Column({ type: "timestamp" })
  date!: Date;

  @Column({ type: "text", nullable: true })
  location!: string | null;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "text", nullable: true })
  opponent!: string | null;

  @Column({ type: "text", nullable: true })
  result!: string | null;

  @Column({ type: "text", nullable: true })
  imageKey!: string | null;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  @CreateDateColumn({ type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp" })
  updatedAt!: Date;
}
