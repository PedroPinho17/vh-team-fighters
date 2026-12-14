import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { HeroImageMode } from "../enums";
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

  /** CSS background-position for the hero image (keywords or `x% y%`). */
  @Column({ type: "text", nullable: true })
  heroImagePosition!: string | null;

  /** Full-bleed photo vs contained emblem beside the copy. Not translatable. */
  @Column({
    type: "enum",
    enum: HeroImageMode,
    enumName: "HeroImageMode",
    default: HeroImageMode.BACKGROUND,
  })
  heroImageMode!: HeroImageMode;

  @Column({ type: "text", nullable: true })
  logoKey!: string | null;

  @Column({ type: "text", nullable: true })
  faviconKey!: string | null;

  /** Backoffice login image; null = the homepage hero image. */
  @Column({ type: "text", nullable: true })
  loginImageKey!: string | null;

  /** Short “O clube” blurb under the hero (falls back to bodyText). */
  @Column({ type: "text", nullable: true })
  clubIntro!: string | null;

  /** «O clube» section heading (falls back to UI_COPY). */
  @Column({ type: "text", nullable: true })
  clubHeading!: string | null;

  /** History link label under the club intro (falls back to UI_COPY). */
  @Column({ type: "text", nullable: true })
  clubLinkLabel!: string | null;

  /** Pillar 1 icon name from the shared allowlist (untranslated). */
  @Column({ type: "text", nullable: true })
  clubPillar1Icon!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar1Title!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar1Text!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar2Icon!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar2Title!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar2Text!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar3Icon!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar3Title!: string | null;

  @Column({ type: "text", nullable: true })
  clubPillar3Text!: string | null;

  /** Label for the quick-info strip CTA (e.g. aula experimental). */
  @Column({ type: "text", nullable: true })
  quickInfoCtaLabel!: string | null;

  /** Ordered homepage section keys (hero is always first and not listed). */
  @Column({
    type: "jsonb",
    default: () =>
      `'["club","modalities","schedule","people","plans","newsEvents","sponsors","faq","contact"]'::jsonb`,
  })
  sectionOrder!: string[];

  /** Per-section visibility toggles (module flags still apply on top). */
  @Column({
    type: "jsonb",
    default: () =>
      `'{"club":true,"modalities":true,"schedule":true,"people":true,"plans":true,"newsEvents":true,"sponsors":true,"faq":true,"contact":true}'::jsonb`,
  })
  sectionVisibility!: Record<string, boolean>;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
