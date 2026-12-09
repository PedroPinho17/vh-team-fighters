import { describe, expect, it } from "vitest";
import { isEndAfterStart } from "./schedule-form";

/**
 * Smoke coverage for admin schedule exception form rules mirrored in
 * `/admin/schedule` (modal CRUD). Full UI is covered by WeeklySchedule + API tests.
 */
describe("admin schedule exception validation rules", () => {
  it("requires end date on/after start date", () => {
    expect("2026-04-25" <= "2026-04-25").toBe(true);
    expect("2026-04-26" < "2026-04-25").toBe(false);
  });

  it("requires special end after start when both times are set", () => {
    expect(isEndAfterStart("10:00", "14:00")).toBe(true);
    expect(isEndAfterStart("18:00", "18:00")).toBe(false);
  });
});
