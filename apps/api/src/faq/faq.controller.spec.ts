import { beforeEach, describe, expect, it, vi } from "vitest";
import { FaqController } from "./faq.controller";

describe("FaqController", () => {
  const faq = {
    listAdmin: vi.fn(),
    getAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let controller: FaqController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new FaqController(faq as never);
  });

  it("delegates admin routes", async () => {
    await controller.list();
    await controller.getAdmin("f1");
    expect(faq.listAdmin).toHaveBeenCalled();
    expect(faq.getAdmin).toHaveBeenCalledWith("f1");
  });
});
