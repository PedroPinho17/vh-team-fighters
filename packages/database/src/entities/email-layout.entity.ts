import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, UpdateDateColumn } from "typeorm";
import { User } from "./user.entity";

/** The only EmailLayout row: one club, one look for every email. */
export const EMAIL_LAYOUT_ID = "club";

/**
 * Look shared by every email (logo, header image, colour, footer, social links). One row,
 * created the first time «Aparência» is saved; until then the defaults in code are used.
 * A null logo falls back to the site logo (SiteHome."logoKey").
 */
@Entity({ name: "EmailLayout" })
@Check("EmailLayout_single_row_check", `"id" = 'club'`)
@Check("EmailLayout_primaryColor_check", `"primaryColor" ~ '^#[0-9a-f]{6}$'`)
@Check("EmailLayout_theme_check", `"theme" IN ('light', 'dark')`)
@Check("EmailLayout_logoPosition_check", `"logoPosition" IN ('left', 'center', 'right')`)
@Check("EmailLayout_logoSize_check", `"logoSize" IN ('small', 'medium', 'large')`)
@Check("EmailLayout_footerImagePosition_check", `"footerImagePosition" IN ('left', 'center', 'right')`)
@Check("EmailLayout_textAlign_check", `"textAlign" IN ('left', 'center')`)
export class EmailLayout {
  @PrimaryColumn({ type: "varchar", length: 20, default: EMAIL_LAYOUT_ID })
  id!: string;

  @Column({ type: "text", nullable: true })
  logoKey!: string | null;

  @Column({ type: "text", nullable: true })
  headerImageKey!: string | null;

  @Column({ type: "varchar", length: 7 })
  primaryColor!: string;

  @Column({ type: "text", nullable: true })
  footerText!: string | null;

  @Column({ type: "text", nullable: true })
  instagramUrl!: string | null;

  @Column({ type: "text", nullable: true })
  facebookUrl!: string | null;

  @Column({ type: "text", nullable: true })
  websiteUrl!: string | null;

  @Column({ type: "varchar", length: 20, nullable: true })
  whatsappNumber!: string | null;

  @Column({ type: "text", nullable: true })
  legalNote!: string | null;

  @Column({ type: "text", default: "light" })
  theme!: string;

  @Column({ type: "text", default: "center" })
  logoPosition!: string;

  @Column({ type: "text", default: "medium" })
  logoSize!: string;

  @Column({ type: "text", nullable: true })
  footerImageKey!: string | null;

  @Column({ type: "text", default: "center" })
  footerImagePosition!: string;

  @Column({ type: "text", nullable: true })
  footerImageLinkUrl!: string | null;

  @Column({ type: "text", default: "left" })
  textAlign!: string;

  @Column({ type: "text", default: "Cumprimentos,\nVH Team Fighters" })
  signature!: string;

  @Column({ type: "text", nullable: true })
  updatedByUserId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "updatedByUserId" })
  updatedBy?: User | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
