import { randomUUID } from "node:crypto";
import {
  BeforeInsert,
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import type { CustomPageStatus, PageBlock } from "@vh/shared";

/**
 * CMS custom page built from ordered blocks (heading, text, image, callout).
 * Prompt 10 can add richer block types without changing this schema — blocks stay jsonb.
 */
@Entity({ name: "CustomPage" })
@Index("CustomPage_slug_key", ["slug"], { unique: true })
@Check("CustomPage_status_check", `"status" IN ('DRAFT', 'PUBLISHED')`)
export class CustomPage {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: "varchar", length: 120 })
  slug!: string;

  @Column({ type: "varchar", length: 20, default: "DRAFT" })
  status!: CustomPageStatus;

  @Column({ type: "timestamptz", nullable: true })
  publishedAt!: Date | null;

  @Column({ type: "varchar", length: 160 })
  title!: string;

  @Column({ type: "text", nullable: true })
  intro!: string | null;

  @Column({ type: "varchar", length: 160, nullable: true })
  seoTitle!: string | null;

  @Column({ type: "varchar", length: 320, nullable: true })
  seoDescription!: string | null;

  @Column({ type: "jsonb", default: () => "'[]'::jsonb" })
  blocks!: PageBlock[];

  @CreateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
