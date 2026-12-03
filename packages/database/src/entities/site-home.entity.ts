import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "SiteHome" })
export class SiteHome extends BaseIdEntity {
  @Column({ type: "text" })
  heroTitle!: string;

  @Column({ type: "text" })
  heroSubtitle!: string;

  @Column({ type: "text" })
  bodyText!: string;

  @Column({ type: "text" })
  ctaPrimaryLabel!: string;

  @Column({ type: "text" })
  ctaPrimaryHref!: string;

  @Column({ type: "text", nullable: true })
  ctaSecondaryLabel!: string | null;

  @Column({ type: "text", nullable: true })
  ctaSecondaryHref!: string | null;

  @Column({ type: "text", nullable: true })
  heroImageKey!: string | null;

  @Column({ type: "text", nullable: true })
  logoKey!: string | null;

  @Column({ type: "text", nullable: true })
  faviconKey!: string | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
