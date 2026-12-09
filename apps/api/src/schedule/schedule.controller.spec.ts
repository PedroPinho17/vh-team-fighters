import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScheduleController } from "./schedule.controller";

describe("ScheduleController", () => {
  const scheduleService = {
    listPublic: vi.fn(),
    listAdmin: vi.fn(),
    getAdmin: vi.fn(),
    create: vi.fn(),
    createBulk: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let controller: ScheduleController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new ScheduleController(scheduleService as never);
  });

  it("delegates to schedule service", async () => {
    await controller.listPublic();
    await controller.listAdmin();
    await controller.getAdmin("s1");
    await controller.create({ day: "MONDAY" } as never);
    await controller.createBulk({ days: ["MONDAY", "TUESDAY"] } as never);
    await controller.update("s1", { day: "TUESDAY" } as never);
    await controller.remove("s1");
    expect(scheduleService.getAdmin).toHaveBeenCalledWith("s1");
    expect(scheduleService.createBulk).toHaveBeenCalled();
    expect(scheduleService.remove).toHaveBeenCalledWith("s1");
  });
});
