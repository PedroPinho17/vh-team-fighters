import { Transform } from "class-transformer";
import { IsString, MaxLength, MinLength } from "class-validator";

export class AssistantQueryDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: "A pergunta deve ter pelo menos 2 caracteres." })
  @MaxLength(500, { message: "A pergunta não pode exceder 500 caracteres." })
  question!: string;
}
