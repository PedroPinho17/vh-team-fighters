import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModalitiesController } from "./modalities.controller";

describe("ModalitiesController", () => {
  const modalities = {
    listAdmin: vi.fn(),
    getAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let controller: ModalitiesController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new ModalitiesController(modalities as never);
  });

  it("delegates admin routes", async () => {
    await controller.list();
    await controller.getAdmin("m1");
    expect(modalities.listAdmin).toHaveBeenCalled();
    expect(modalities.getAdmin).toHaveBeenCalledWith("m1");
  });
});
