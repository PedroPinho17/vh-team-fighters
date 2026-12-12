import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

/** Who can read a document through the assistants. */
export const ASSISTANT_DOCUMENT_VISIBILITIES = ["PUBLIC", "INTERNAL"] as const;
export type AssistantDocumentVisibility = (typeof ASSISTANT_DOCUMENT_VISIBILITIES)[number];

/**
 * A PDF the assistants can search («Documentos do assistente»). `PUBLIC` documents are read
 * by the public chat and the internal assistant; `INTERNAL` ones only by the internal
 * assistant. The file lives in object storage under `assistant-docs/` with a random key that
 * is never shown; it is served only through the API. The text is kept per page in
 * `AssistantDocumentPage` for full-text search.
 */
@Entity({ name: "AssistantDocument" })
export class AssistantDocument extends BaseIdEntity {
  @Column({ type: "text" })
  name!: string;

  @Column({ type: "varchar", length: 10 })
  visibility!: AssistantDocumentVisibility;

  @Column({ type: "text" })
  storageKey!: string;

  @Column({ type: "text" })
  fileName!: string;

  @Column({ type: "integer" })
  sizeBytes!: number;

  @Column({ type: "integer" })
  pageCount!: number;

  /** Pages with any text; 0 means a scanned PDF the search cannot read. */
  @Column({ type: "integer", default: 0 })
  textPages!: number;

  @Column({ type: "text", nullable: true })
  uploadedByUserId!: string | null;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
