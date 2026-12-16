import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import type { NavLink } from "../enums";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "SiteSettings" })
export class SiteSettings extends BaseIdEntity {
  @Column({ type: "text" })
  clubName!: string;

  /** Primary line of the crest wordmark in the public header (default «VH TEAM»). */
  @Column({ type: "text", default: "VH TEAM" })
  headerBrandLine1!: string;

  /** Secondary line of the crest wordmark (default «FIGHTERS»; empty = single-line). */
  @Column({ type: "text", default: "FIGHTERS" })
  headerBrandLine2!: string;

  @Column({ type: "text", nullable: true })
  footerSlogan!: string | null;

  @Column({ type: "text", nullable: true })
  defaultSeoTitle!: string | null;

  @Column({ type: "text", nullable: true })
  defaultSeoDescription!: string | null;

  @Column({ type: "jsonb", default: () => "'[]'::jsonb" })
  navigationLinks!: NavLink[];

  @Column({ type: "text", nullable: true })
  associationHours!: string | null;

  @Column({ type: "text", nullable: true })
  associationAddress!: string | null;

  /** Media key under `branding/` for the association logo (/associacao + map pin). */
  @Column({ type: "text", nullable: true })
  associationLogoKey!: string | null;

  /** WGS84 latitude for the association map pin (nullable until set in admin). */
  @Column({
    type: "numeric",
    precision: 10,
    scale: 7,
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | null) =>
        value == null || value === "" ? null : Number(value),
    },
  })
  associationLatitude!: number | null;

  /** WGS84 longitude for the association map pin (nullable until set in admin). */
  @Column({
    type: "numeric",
    precision: 10,
    scale: 7,
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | null) =>
        value == null || value === "" ? null : Number(value),
    },
  })
  associationLongitude!: number | null;

  @Column({ type: "text", nullable: true })
  associationInstagram!: string | null;

  @Column({ type: "text", nullable: true })
  associationWhatsapp!: string | null;

  /** Club founding year shown on /historia (never translated). */
  @Column({ type: "int", nullable: true })
  historyFoundedYear!: number | null;

  /** Founder / head coach name on /historia (legacy fallback; never translated). */
  @Column({ type: "text", nullable: true })
  historyFounderName!: string | null;

  /** Linked coach Person for the club founder (preferred over historyFounderName). */
  @Column({ type: "text", nullable: true })
  historyFounderPersonId!: string | null;

  /** World-titles KPI number on /lutadores (null = hide second stat). Range 0–999. */
  @Column({ type: "int", nullable: true })
  fightersWorldTitlesCount!: number | null;

  /** World-titles KPI label on /lutadores (null/empty = UI fallback «títulos mundiais»). */
  @Column({ type: "text", nullable: true })
  fightersWorldTitlesLabel!: string | null;

  /** Days before an association event to show the top bar (0 = off). Range 0–60. */
  @Column({ type: "int", default: 7 })
  associationBarDaysBefore!: number;

  /** Inbox for new enrollment emails (admin-only; never public). */
  @Column({ type: "text", nullable: true })
  enrollmentNotifyEmail!: string | null;

  /** Days ahead to surface schedule exception notices. Range 1–60. */
  @Column({ type: "int", default: 14 })
  scheduleNoticeDaysAhead!: number;

  /** How many news posts on the homepage. Range 1–12. */
  @Column({ type: "int", default: 3 })
  homeNewsCount!: number;

  /** How many upcoming events on the homepage. Range 1–12. */
  @Column({ type: "int", default: 3 })
  homeEventsCount!: number;

  /** Max featured modalities / coaches / fighters on the homepage. Range 1–12. */
  @Column({ type: "int", default: 3 })
  homeFeaturedMax!: number;

  /** Max sponsors in the site footer (0 = hide). Range 0–24. */
  @Column({ type: "int", default: 8 })
  footerSponsorsMax!: number;

  /** «Quem lidera o clube» on /historia (false = section hidden). */
  @Column({ type: "boolean", default: false })
  leadershipEnabled!: boolean;

  /** Section title (null/empty = UI default «Quem lidera o clube»). Translated. */
  @Column({ type: "text", nullable: true })
  leadershipTitle!: string | null;

  /** Section intro (null/empty = UI default). Translated. */
  @Column({ type: "text", nullable: true })
  leadershipIntro!: string | null;

  /** President name (never translated); the president card needs it. Max 80. */
  @Column({ type: "text", nullable: true })
  presidentName!: string | null;

  /** President role line, e.g. «Presidente da VH Team Fighters». Translated. Max 80. */
  @Column({ type: "text", nullable: true })
  presidentRoleLabel!: string | null;

  /** President quote (optional). Translated. Max 280. */
  @Column({ type: "text", nullable: true })
  presidentQuote!: string | null;

  /** Media key under `people/` for the president photo (public bucket). */
  @Column({ type: "text", nullable: true })
  presidentPhotoKey!: string | null;

  /** Show the founder card (the coach linked by historyFounderPersonId). */
  @Column({ type: "boolean", default: true })
  leadershipShowFounder!: boolean;

  /** Short founder text on the founder card. Translated. Max 200. */
  @Column({ type: "text", nullable: true })
  founderBlurb!: string | null;

  /** PWA short_name (max 12); null → "VHTF". */
  @Column({ type: "text", nullable: true })
  appShortName!: string | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
