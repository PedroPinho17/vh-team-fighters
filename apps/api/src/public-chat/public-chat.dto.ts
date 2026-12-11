import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";
import { parsePublicLocale, type PublicLocale } from "../translate/public-locale";

export class PublicChatHistoryTurnDto {
  @IsIn(["user", "assistant"], {
    message: "Cada mensagem do histórico tem de ter role «user» ou «assistant».",
  })
  role!: "user" | "assistant";

  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(1200, { message: "Cada mensagem do histórico não pode exceder 1200 caracteres." })
  content!: string;
}

export class PublicChatDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: "A mensagem deve ter pelo menos 2 caracteres." })
  @MaxLength(400, { message: "A mensagem não pode exceder 400 caracteres." })
  message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6, { message: "O histórico não pode ter mais de 6 mensagens." })
  @ValidateNested({ each: true })
  @Type(() => PublicChatHistoryTurnDto)
  history?: PublicChatHistoryTurnDto[];

  /** Reply language. Invalid values fall back to Portuguese. */
  @Transform(({ value }) => parsePublicLocale(value))
  @IsOptional()
  @IsIn(["pt", "en", "es", "fr"])
  locale?: PublicLocale;
}
