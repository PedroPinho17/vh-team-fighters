import { describe, expect, it } from "vitest";
import { MemberStatus } from "@vh/database";
import { nextLeftAt } from "./member-exit";

const today = "2026-05-10";

describe("nextLeftAt", () => {
  it("an active athlete has no exit date", () => {
    expect(nextLeftAt(null, MemberStatus.ACTIVE, today)).toBeNull();
    expect(nextLeftAt({ status: MemberStatus.LEFT, leftAt: "2026-01-01" }, MemberStatus.ACTIVE, today)).toBeNull();
  });

  it("a new exit is dated today (also when created already out)", () => {
    expect(nextLeftAt(null, MemberStatus.LEFT, today)).toBe(today);
    expect(nextLeftAt({ status: MemberStatus.ACTIVE, leftAt: null }, MemberStatus.PAUSED, today)).toBe(today);
  });

  it("PAUSED ↔ LEFT keeps the original exit date", () => {
    expect(nextLeftAt({ status: MemberStatus.PAUSED, leftAt: "2026-02-01" }, MemberStatus.LEFT, today)).toBe("2026-02-01");
    expect(nextLeftAt({ status: MemberStatus.LEFT, leftAt: "2026-02-01" }, MemberStatus.LEFT, today)).toBe("2026-02-01");
  });

  it("an out member without a date (data before the column) gets today", () => {
    expect(nextLeftAt({ status: MemberStatus.LEFT, leftAt: null }, MemberStatus.LEFT, today)).toBe(today);
  });
});
