import { Transform } from "class-transformer";
import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

/** Most views one question may name (the catalogue has fewer than this). */
export const ASSISTANT_VIEWS_MAX = 50;

/** Trims each name and drops blanks and repeats; anything that is not a string is left for the validators. */
export function normalizeViewNames(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      out.push(item);
      continue;
    }
    const name = item.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

export class AssistantQueryDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: "A pergunta deve ter pelo menos 2 caracteres." })
  @MaxLength(500, { message: "A pergunta não pode exceder 500 caracteres." })
  question!: string;

  /**
   * Tables (SQL views) to focus this question on. Only narrows what the role may read: names
   * outside the caller's allowed views are ignored, and none left is a 400.
   */
  @IsOptional()
  @Transform(({ value }) => normalizeViewNames(value))
  @IsArray({ message: "As tabelas escolhidas devem ser uma lista." })
  @ArrayMaxSize(ASSISTANT_VIEWS_MAX, { message: `Escolhe no máximo ${ASSISTANT_VIEWS_MAX} tabelas.` })
  @IsString({ each: true, message: "Cada tabela escolhida deve ser um nome." })
  @MaxLength(80, { each: true, message: "O nome de uma tabela não pode exceder 80 caracteres." })
  views?: string[];
}
