import { ArrayMaxSize, IsArray, IsIn, IsString, MaxLength } from "class-validator";
import type { PublicLocale } from "./public-locale";

export class AdminTranslateDto {
  @IsArray()
  @ArrayMaxSize(40, { message: "No máximo 40 textos por pedido." })
  @IsString({ each: true })
  @MaxLength(4000, { each: true, message: "Cada texto não pode exceder 4000 caracteres." })
  texts!: string[];

  @IsIn(["pt", "en", "es", "fr"], { message: "Idioma inválido (pt, en, es ou fr)." })
  targetLocale!: PublicLocale;
}
