import { BeforeInsert, PrimaryColumn } from "typeorm";
import { createId } from "@paralleldrive/cuid2";

export abstract class BaseIdEntity {
  @PrimaryColumn({ type: "text" })
  id!: string;

  @BeforeInsert()
  protected assignId(): void {
    if (!this.id) {
      this.id = createId();
    }
  }
}
