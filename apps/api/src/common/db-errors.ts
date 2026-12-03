import {
  ArgumentsHost,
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

/**
 * Safety net: any unique violation not handled by a service becomes
 * 409 «Registo duplicado.» instead of 500. Other query errors keep Nest's
 * default handling (500).
 */
@Catch(QueryFailedError)
export class QueryFailedExceptionFilter extends BaseExceptionFilter {
  override catch(exception: QueryFailedError, host: ArgumentsHost): void {
    if (isUniqueViolation(exception)) {
      super.catch(new ConflictException("Registo duplicado."), host);
      return;
    }
    super.catch(exception, host);
  }
}
