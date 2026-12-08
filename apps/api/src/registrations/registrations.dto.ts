import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsString, MaxLength } from "class-validator";
import { LEGACY_BULK_MAX } from "./registration-status";

/** «Marcar selecionados como anteriores à app»: up to 200 athletes in one transaction. */
export class BulkLegacyDto {
  @IsArray()
  @ArrayMinSize(1, { message: "Seleciona pelo menos um atleta." })
  @ArrayMaxSize(LEGACY_BULK_MAX, { message: `No máximo ${LEGACY_BULK_MAX} atletas de cada vez.` })
  @ArrayUnique((id: string) => id, { message: "Há atletas repetidos na seleção." })
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  memberIds!: string[];
}
