import { describe, expect, it } from "vitest";
import { userInitials } from "./user-initials";

describe("userInitials", () => {
  it("takes the first and last name", () => {
    expect(userInitials("Admin VH")).toBe("AV");
    expect(userInitials("  pedro  da silva pinho ")).toBe("PP");
    expect(userInitials("Óscar Ândrade")).toBe("ÓÂ");
  });

  it("uses two letters of a single name and «?» without one", () => {
    expect(userInitials("Pedro")).toBe("PE");
    expect(userInitials("J")).toBe("J");
    expect(userInitials("")).toBe("?");
    expect(userInitials(null)).toBe("?");
    expect(userInitials(undefined)).toBe("?");
  });
});
