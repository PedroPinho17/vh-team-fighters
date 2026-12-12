import { describe, expect, it } from "vitest";
import { TWO_FACTOR_MANDATORY_MESSAGE, assertTwoFactorMayBeDisabled } from "./two-factor-disable-guard";

describe("assertTwoFactorMayBeDisabled", () => {
  it("refuses for management roles", () => {
    for (const role of ["SUPER_ADMIN", "ADMIN", "PRESIDENT"]) {
      expect(() => assertTwoFactorMayBeDisabled(role), role).toThrow(TWO_FACTOR_MANDATORY_MESSAGE);
    }
  });

  it("allows the other roles to turn it off", () => {
    for (const role of ["EDITOR", "NONE", undefined]) {
      expect(() => assertTwoFactorMayBeDisabled(role)).not.toThrow();
    }
  });
});
