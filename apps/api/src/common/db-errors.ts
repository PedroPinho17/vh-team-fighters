import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { QueryFailedError } from "typeorm";

/** PostgreSQL SQLSTATE for unique_violation. */
export const PG_UNIQUE_VIOLATION = "23505";

export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown } | undefined;
  return driverError?.code === PG_UNIQUE_VIOLATION;
}

/** PostgreSQL SQLSTATE for foreign_key_violation. */
export const PG_FOREIGN_KEY_VIOLATION = "23503";

export function isForeignKeyViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown } | undefined;
  return driverError?.code === PG_FOREIGN_KEY_VIOLATION;
}

/** PostgreSQL SQLSTATE for invalid_text_representation (e.g. bad UUID). */
export const PG_INVALID_TEXT_REPRESENTATION = "22P02";

export function isInvalidTextRepresentation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown } | undefined;
  return driverError?.code === PG_INVALID_TEXT_REPRESENTATION;
}

/**
 * Safety net: unique violations → 409; invalid UUID / FK violations → 400
 * with clean pt-PT copy. Other query errors keep Nest's default handling (500).
 */
@Catch(QueryFailedError)
export class QueryFailedExceptionFilter extends BaseExceptionFilter {
  override catch(exception: QueryFailedError, host: ArgumentsHost): void {
    if (isUniqueViolation(exception)) {
      super.catch(new ConflictException("Registo duplicado."), host);
      return;
    }
    if (isInvalidTextRepresentation(exception)) {
      super.catch(new BadRequestException("O identificador indicado é inválido."), host);
      return;
    }
    if (isForeignKeyViolation(exception)) {
      super.catch(
        new BadRequestException("A referência indicada não existe ou já não é válida."),
        host,
      );
      return;
    }
    super.catch(exception, host);
  }
}
