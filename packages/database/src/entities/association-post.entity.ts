import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { AssociationPostCategory } from "../enums";
import { BaseIdEntity } from "./base-id";

@Entity({ name: "AssociationPost" })
@Index("AssociationPost_published_order_idx", ["published", "order"])
@Index("AssociationPost_category_published_idx", ["category", "published"])
export class AssociationPost extends BaseIdEntity {
  @Column({ type: "text" })
  title!: string;

  @Column({
    type: "enum",
    enum: AssociationPostCategory,
    enumName: "AssociationPostCategory",
  })
  category!: AssociationPostCategory;

  @Column({ type: "timestamp", precision: 3, nullable: true })
  eventDate!: Date | null;

  @Column({ type: "text", nullable: true })
  eventTimeLabel!: string | null;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "text", nullable: true })
  imageUrl!: string | null;

  @Column({ type: "boolean", default: false })
  whatsappReservationEnabled!: boolean;

  @Column({ type: "boolean", default: true })
  published!: boolean;

  @Column({ type: "int", default: 0 })
  order!: number;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;
}
