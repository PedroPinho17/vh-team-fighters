import { Column, Entity, Index, Unique, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

export type ContentTranslationSource = "deepl" | "manual";

/**
 * One translated CMS text: (entity, field, locale) → value.
 * Portuguese stays on the entity. `deepl` rows are suggestions; `manual` rows are admin
 * overrides and always win. `sourceHash` is the SHA-256 of the Portuguese text the row was
 * made from, so a later change to the Portuguese marks it as out of date.
 */
@Entity({ name: "ContentTranslation" })
@Unique("ContentTranslation_entity_field_locale_key", [
  "entityType",
  "entityId",
  "field",
  "locale",
])
@Index("ContentTranslation_entityType_entityId_idx", ["entityType", "entityId"])
export class ContentTranslation extends BaseIdEntity {
  /** A ContentEntityType from @vh/shared (kept as text so new types need no migration). */
  @Column({ type: "varchar", length: 40 })
  entityType!: string;

  @Column({ type: "varchar", length: 128 })
  entityId!: string;

  @Column({ type: "varchar", length: 60 })
  field!: string;

  /** en, es or fr. */
  @Column({ type: "varchar", length: 5 })
  locale!: string;

  @Column({ type: "text" })
  value!: string;

  @Column({ type: "varchar", length: 10, default: "deepl" })
  source!: ContentTranslationSource;

  /** SHA-256 hex of the normalized Portuguese text this translation was made from. */
  @Column({ type: "varchar", length: 64 })
  sourceHash!: string;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  /** User id of the admin who last saved it (null for automatic DeepL rows). */
  @Column({ type: "varchar", length: 64, nullable: true })
  updatedBy!: string | null;
}
