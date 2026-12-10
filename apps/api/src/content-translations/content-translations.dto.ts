import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidationArguments,
  ValidationOptions,
  registerDecorator,
} from "class-validator";
import {
  CONTENT_ENTITY_TYPES,
  PUBLIC_LOCALES_NON_PT,
  TRANSLATION_AREAS,
  TRANSLATION_STATUSES,
  isKnownField,
  type ContentEntityType,
  type NonPtLocale,
  type TranslationArea,
  type TranslationStatus,
} from "@vh/shared";

export const TRANSLATION_VALUE_MAX = 20000;

const ENTITY_TYPE_MESSAGE = "Tipo de conteúdo desconhecido.";
const LOCALE_MESSAGE = "Idioma inválido (en, es ou fr).";

/** The property must be a translatable field of the `entityType` sent in the same body/query. */
function IsTranslatableField(options?: ValidationOptions) {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: "isTranslatableField",
      target: target.constructor,
      propertyName,
      options: {
        message: "Campo não traduzível para este tipo de conteúdo.",
        ...options,
      },
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          return isKnownField((args.object as { entityType?: unknown }).entityType, value);
        },
      },
    });
  };
}

class EntityRefDto {
  @IsIn([...CONTENT_ENTITY_TYPES], { message: ENTITY_TYPE_MESSAGE })
  entityType!: ContentEntityType;

  @IsString()
  @IsNotEmpty({ message: "Indica o conteúdo a traduzir." })
  @MaxLength(128)
  entityId!: string;
}

export class GetTranslationsQueryDto extends EntityRefDto {}

export class UpsertTranslationDto extends EntityRefDto {
  @IsString()
  @IsTranslatableField()
  field!: string;

  @IsIn([...PUBLIC_LOCALES_NON_PT], { message: LOCALE_MESSAGE })
  locale!: NonPtLocale;

  @IsString()
  @MaxLength(TRANSLATION_VALUE_MAX, {
    message: `A tradução não pode exceder ${TRANSLATION_VALUE_MAX} caracteres.`,
  })
  value!: string;
}

/** Query strings arrive as text: "true" / "1" are true, anything else is false. */
const toBoolean = ({ value }: { value: unknown }) =>
  value === true || value === "true" || value === "1";

export const OVERVIEW_PAGE_SIZE = 100;
export const OVERVIEW_MAX_PAGE_SIZE = 500;

export class DeleteTranslationQueryDto extends EntityRefDto {
  @IsString()
  @IsTranslatableField()
  field!: string;

  @IsIn([...PUBLIC_LOCALES_NON_PT], { message: LOCALE_MESSAGE })
  locale!: NonPtLocale;

  /**
   * "Repor automática" in one request: removes the manual override and asks DeepL for a
   * fresh suggestion. The answer says whether DeepL replied (`regenerated`).
   */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  regenerate?: boolean;
}

export class GenerateTranslationsDto extends EntityRefDto {
  /** Omitted: every translatable field of the entity (only empty or stale DeepL ones). */
  @IsOptional()
  @IsString()
  @IsTranslatableField()
  field?: string;

  /** Omitted: en, es and fr. */
  @IsOptional()
  @IsIn([...PUBLIC_LOCALES_NON_PT], { message: LOCALE_MESSAGE })
  locale?: NonPtLocale;

  /**
   * Replace a manual translation with the DeepL one. Default false: a manual override is
   * never touched by "Gerar com DeepL" / "Traduzir tudo".
   */
  @IsOptional()
  @IsBoolean()
  overwriteManual?: boolean;
}

export class TranslationsOverviewQueryDto {
  @IsOptional()
  @IsIn(Object.keys(TRANSLATION_AREAS), { message: "Área desconhecida." })
  area?: TranslationArea;

  @IsOptional()
  @IsIn([...PUBLIC_LOCALES_NON_PT], { message: LOCALE_MESSAGE })
  locale?: NonPtLocale;

  @IsOptional()
  @IsIn([...TRANSLATION_STATUSES], { message: "Estado inválido." })
  status?: TranslationStatus;

  /** Page size (default 100, at most 500). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "Limite inválido." })
  @Min(1, { message: "Limite inválido." })
  @Max(OVERVIEW_MAX_PAGE_SIZE, { message: "Limite inválido." })
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "Deslocamento inválido." })
  @Min(0, { message: "Deslocamento inválido." })
  offset?: number;
}

export class TranslationSummaryQueryDto {
  @IsIn([...CONTENT_ENTITY_TYPES], { message: ENTITY_TYPE_MESSAGE })
  entityType!: ContentEntityType;
}

export const GENERATE_MISSING_DEFAULT_LIMIT = 25;
export const GENERATE_MISSING_MAX_LIMIT = 50;

export class GenerateMissingTranslationsDto {
  @IsOptional()
  @IsIn(Object.keys(TRANSLATION_AREAS), { message: "Área desconhecida." })
  area?: TranslationArea;

  @IsOptional()
  @IsIn([...CONTENT_ENTITY_TYPES], { message: ENTITY_TYPE_MESSAGE })
  entityType?: ContentEntityType;

  @IsOptional()
  @IsIn([...PUBLIC_LOCALES_NON_PT], { message: LOCALE_MESSAGE })
  locale?: NonPtLocale;

  /** Entities per batch (default 25, at most 50). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "Limite inválido." })
  @Min(1, { message: "Limite inválido." })
  @Max(GENERATE_MISSING_MAX_LIMIT, { message: "Limite inválido." })
  limit?: number;
}
