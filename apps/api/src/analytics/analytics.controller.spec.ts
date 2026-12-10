import { describe, expect, it, vi } from "vitest";
import { AnalyticsController } from "./analytics.controller";

describe("AnalyticsController", () => {
  it("forwards months to the service", async () => {
    const analytics = {
      getClubAnalytics: vi.fn().mockResolvedValue({ months: 6 }),
    };
    const controller = new AnalyticsController(analytics as never);
    await expect(controller.getClub("6")).resolves.toEqual({ months: 6 });
    expect(analytics.getClubAnalytics).toHaveBeenCalledWith("6");
  });
});
