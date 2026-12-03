import { afterEach, describe, expect, it, vi } from "vitest";
import { ConflictException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { QueryFailedError } from "typeorm";
import { QueryFailedExceptionFilter, isUniqueViolation } from "./db-errors";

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

  it("forwards other query errors unchanged", () => {
    const superCatch = vi
      .spyOn(BaseExceptionFilter.prototype, "catch")
      .mockImplementation(() => undefined);
    const error = queryError("23503");
    new QueryFailedExceptionFilter().catch(error, {} as never);
    expect(superCatch).toHaveBeenCalledWith(error, {});
  });
});
