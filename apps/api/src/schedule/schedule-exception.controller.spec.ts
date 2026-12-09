import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScheduleExceptionController } from "./schedule-exception.controller";

describe("ScheduleExceptionController", () => {
  const exceptions = {
    listPublic: vi.fn(),
    listAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  const user = { id: "u1", role: "ADMIN" };
  let controller: ScheduleExceptionController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new ScheduleExceptionController(exceptions as never);
  });

  it("delegates public list with from/to", async () => {
    await controller.listPublic({ from: "2026-04-20", to: "2026-05-20" });
    expect(exceptions.listPublic).toHaveBeenCalledWith("2026-04-20", "2026-05-20");
  });

  it("delegates admin CRUD with actor", async () => {
    await controller.listAdmin();
    await controller.create({ title: "X" } as never, user as never);
    await controller.update("e1", { title: "Y" } as never, user as never);
    await controller.remove("e1", user as never);
    expect(exceptions.listAdmin).toHaveBeenCalled();
    expect(exceptions.create).toHaveBeenCalledWith({ title: "X" }, user);
    expect(exceptions.update).toHaveBeenCalledWith("e1", { title: "Y" }, user);
    expect(exceptions.remove).toHaveBeenCalledWith("e1", user);
  });
});
