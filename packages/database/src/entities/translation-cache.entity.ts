import { randomUUID } from "node:crypto";
import { BeforeInsert, Column, CreateDateColumn, Entity, PrimaryColumn, Unique, UpdateDateColumn } from "typeorm";

/**
 * PostgreSQL cache for DeepL translations of public copy.
 * The same normalized Portuguese source is never sent twice for a target language.
 */
@Entity({ name: "TranslationCache" })
@Unique("TranslationCache_sourceHash_targetLang_key", ["sourceHash", "targetLang"])
export class TranslationCache {
  @PrimaryColumn({ type: "uuid" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) this.id = randomUUID();
  }

  /** SHA-256 hex of the normalized source text. */
  @Column({ type: "varchar", length: 64 })
  sourceHash!: string;

  @Column({ type: "varchar", length: 10, default: "pt" })
  sourceLang!: string;

  /** DeepL target code: en-GB, es or fr. */
  @Column({ type: "varchar", length: 10 })
  targetLang!: string;

  @Column({ type: "text" })
  sourceText!: string;

  @Column({ type: "text" })
  translatedText!: string;

  @CreateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
