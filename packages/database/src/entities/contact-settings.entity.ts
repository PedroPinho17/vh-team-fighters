import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { BaseIdEntity } from "./base-id";

export type OpeningHourEntry = {
  day: string;
  open?: string;
  close?: string;
  closed?: boolean;
};

@Entity({ name: "ContactSettings" })
export class ContactSettings extends BaseIdEntity {
  @Column({ type: "text", nullable: true })
  address!: string | null;

  @Column({ type: "text", nullable: true })
  mapEmbedUrl!: string | null;

  @Column({ type: "double precision", nullable: true })
  latitude!: number | null;

  @Column({ type: "double precision", nullable: true })
  longitude!: number | null;

  @Column({ type: "text", nullable: true })
  phone!: string | null;

  @Column({ type: "text", nullable: true })
  email!: string | null;

  @Column({ type: "text", nullable: true })
  instagramUrl!: string | null;

  @Column({ type: "text", nullable: true })
  facebookUrl!: string | null;

  @Column({ type: "text", nullable: true })
  youtubeUrl!: string | null;

  @Column({ type: "jsonb", nullable: true })
  openingHours!: OpeningHourEntry[] | null;

  @UpdateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  updatedAt!: Date;

  @CreateDateColumn({ type: "timestamp", precision: 3, default: () => "CURRENT_TIMESTAMP" })
  createdAt!: Date;
}
