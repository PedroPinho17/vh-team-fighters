import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "Post" })
@Index(["published", "publishedAt"])
@Index(["slug"])
export class Post extends BaseIdEntity {
  @Column({ type: "text" })
  title!: string;

  @Column({ type: "text", unique: true })
  slug!: string;

  @Column({ type: "text", nullable: true })
  excerpt!: string | null;

  @Column({ type: "text" })
  body!: string;

  @Column({ type: "text", nullable: true })
  coverKey!: string | null;

  @Column({ type: "boolean", default: false })
  published!: boolean;

  @Column({ type: "timestamp", nullable: true })
  publishedAt!: Date | null;

  @CreateDateColumn({ type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp" })
  updatedAt!: Date;
}
