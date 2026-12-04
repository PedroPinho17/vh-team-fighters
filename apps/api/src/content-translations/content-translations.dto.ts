import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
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

export class DeleteTranslationQueryDto extends EntityRefDto {
  @IsString()
  @IsTranslatableField()
  field!: string;

  @IsIn([...PUBLIC_LOCALES_NON_PT], { message: LOCALE_MESSAGE })
  locale!: NonPtLocale;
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
}
