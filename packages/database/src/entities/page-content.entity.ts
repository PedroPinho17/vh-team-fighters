import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "PageContent" })
@Index("PageContent_key_key", ["key"], { unique: true })
export class PageContent extends BaseIdEntity {
  @Column({ type: "text" })
  key!: string;

  @Column({ type: "text" })
  title!: string;

  @Column({ type: "text", nullable: true })
  intro!: string | null;

  @Column({ type: "text", nullable: true })
  bodyMarkdown!: string | null;

  @Column({ type: "text", nullable: true })
  seoTitle!: string | null;

  @Column({ type: "text", nullable: true })
  seoDescription!: string | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
