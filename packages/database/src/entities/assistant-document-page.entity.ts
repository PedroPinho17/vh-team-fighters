import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseIdEntity } from "./base-id";
import { AssistantDocument } from "./assistant-document.entity";

/**
 * Text of one page of an assistant document. The migration adds a generated
 * `search tsvector` column (`to_tsvector('portuguese', content)`) with a GIN index; it is not
 * mapped here because only the search query reads it.
 */
@Entity({ name: "AssistantDocumentPage" })
@Index("AssistantDocumentPage_document_page_key", ["documentId", "pageNumber"], { unique: true })
export class AssistantDocumentPage extends BaseIdEntity {
  @Column({ type: "text" })
  documentId!: string;

  @ManyToOne(() => AssistantDocument, { onDelete: "CASCADE" })
  @JoinColumn({ name: "documentId" })
  document?: AssistantDocument;

  @Column({ type: "integer" })
  pageNumber!: number;

  @Column({ type: "text" })
  content!: string;
}
