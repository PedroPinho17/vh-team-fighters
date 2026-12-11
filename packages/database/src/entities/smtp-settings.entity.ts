import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";
import { User } from "./user.entity";

/** The only SmtpSettings row: one club, one outgoing mail config. */
export const SMTP_SETTINGS_ID = "club";

/**
 * Outgoing SMTP configured by Super Admin. Password is AES-256-GCM at rest
 * (ciphertext + iv + auth tag). Missing row → SMTP_* env fallback.
 */
@Entity({ name: "SmtpSettings" })
@Check("SmtpSettings_single_row_check", `"id" = 'club'`)
@Check(
  "SmtpSettings_port_check",
  `"port" IS NULL OR ("port" >= 1 AND "port" <= 65535)`,
)
@Check(
  "SmtpSettings_password_parts_check",
  `(
    ("passwordCiphertext" IS NULL AND "passwordIv" IS NULL AND "passwordAuthTag" IS NULL)
    OR (
      "passwordCiphertext" IS NOT NULL AND "passwordIv" IS NOT NULL AND "passwordAuthTag" IS NOT NULL
    )
  )`,
)
export class SmtpSettings {
  @PrimaryColumn({ type: "varchar", length: 20, default: SMTP_SETTINGS_ID })
  id!: string;

  @Column({ type: "boolean", default: false })
  enabled!: boolean;

  @Column({ type: "text", nullable: true })
  host!: string | null;

  @Column({ type: "int", nullable: true })
  port!: number | null;

  @Column({ type: "boolean", default: false })
  secure!: boolean;

  @Column({ type: "text", nullable: true })
  username!: string | null;

  @Column({ type: "text", nullable: true })
  passwordCiphertext!: string | null;

  @Column({ type: "text", nullable: true })
  passwordIv!: string | null;

  @Column({ type: "text", nullable: true })
  passwordAuthTag!: string | null;

  @Column({ type: "text", nullable: true })
  fromName!: string | null;

  @Column({ type: "text", nullable: true })
  fromAddress!: string | null;

  @Column({ type: "text", nullable: true })
  updatedByUserId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "updatedByUserId" })
  updatedBy?: User | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
