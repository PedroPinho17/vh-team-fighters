import { afterEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { QueryFailedError } from "typeorm";
import {
  QueryFailedExceptionFilter,
  isForeignKeyViolation,
  isInvalidTextRepresentation,
  isUniqueViolation,
} from "./db-errors";

function queryError(code: string) {
  return new QueryFailedError(
    "INSERT INTO ...",
    [],
    Object.assign(new Error("db error"), { code }),
  );
}

describe("isUniqueViolation", () => {
  it("detects SQLSTATE 23505 on QueryFailedError", () => {
    expect(isUniqueViolation(queryError("23505"))).toBe(true);
  });

  it("ignores other SQLSTATEs and non-query errors", () => {
    expect(isUniqueViolation(queryError("23503"))).toBe(false);
    expect(isUniqueViolation(Object.assign(new Error("x"), { code: "23505" }))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});

describe("isInvalidTextRepresentation / isForeignKeyViolation", () => {
  it("detects invalid UUID syntax (22P02) and FK violations (23503)", () => {
    expect(isInvalidTextRepresentation(queryError("22P02"))).toBe(true);
    expect(isInvalidTextRepresentation(queryError("23505"))).toBe(false);
    expect(isForeignKeyViolation(queryError("23503"))).toBe(true);
    expect(isForeignKeyViolation(queryError("22P02"))).toBe(false);
  });
});

describe("QueryFailedExceptionFilter", () => {
  afterEach(() => vi.restoreAllMocks());

  it("maps unique violations to 409 Registo duplicado.", () => {
    const superCatch = vi
      .spyOn(BaseExceptionFilter.prototype, "catch")
      .mockImplementation(() => undefined);
    const host = {} as never;
    new QueryFailedExceptionFilter().catch(queryError("23505"), host);
    const forwarded = superCatch.mock.calls[0][0] as ConflictException;
    expect(forwarded).toBeInstanceOf(ConflictException);
    expect(forwarded.getStatus()).toBe(409);
    expect(forwarded.message).toBe("Registo duplicado.");
  });

  it("maps invalid text representation (22P02) to 400", () => {
    const superCatch = vi
      .spyOn(BaseExceptionFilter.prototype, "catch")
      .mockImplementation(() => undefined);
    new QueryFailedExceptionFilter().catch(queryError("22P02"), {} as never);
    const forwarded = superCatch.mock.calls[0][0] as BadRequestException;
    expect(forwarded).toBeInstanceOf(BadRequestException);
    expect(forwarded.getStatus()).toBe(400);
    expect(forwarded.message).toBe("O identificador indicado é inválido.");
  });

  it("maps foreign key violations (23503) to 400", () => {
    const superCatch = vi
      .spyOn(BaseExceptionFilter.prototype, "catch")
      .mockImplementation(() => undefined);
    new QueryFailedExceptionFilter().catch(queryError("23503"), {} as never);
    const forwarded = superCatch.mock.calls[0][0] as BadRequestException;
    expect(forwarded).toBeInstanceOf(BadRequestException);
    expect(forwarded.getStatus()).toBe(400);
    expect(forwarded.message).toBe("A referência indicada não existe ou já não é válida.");
  });

  it("forwards other query errors unchanged", () => {
    const superCatch = vi
      .spyOn(BaseExceptionFilter.prototype, "catch")
      .mockImplementation(() => undefined);
    const error = queryError("42P01");
    new QueryFailedExceptionFilter().catch(error, {} as never);
    expect(superCatch).toHaveBeenCalledWith(error, {});
  });
});
