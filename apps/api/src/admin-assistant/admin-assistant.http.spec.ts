import { beforeEach, describe, expect, it, vi } from "vitest";
import { Test } from "@nestjs/testing";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { AdminAssistantController } from "./admin-assistant.controller";
import { AdminAssistantService } from "./admin-assistant.service";

describe("AdminAssistantController", () => {
  const assistant = { query: vi.fn() };
  let controller: AdminAssistantController;

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminAssistantController],
      providers: [{ provide: AdminAssistantService, useValue: assistant }],
    })
      .overrideGuard(AdminGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(ModuleFlagGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = moduleRef.get(AdminAssistantController);
  });

  it("forwards query for ADMIN", async () => {
    assistant.query.mockResolvedValue({
      answer: "ok",
      toolsUsed: [],
      tables: [],
      generatedAt: "2026-03-01T00:00:00.000Z",
    });
    const result = await controller.query(
      { question: "quantos atletas?" },
      { id: "u1", role: UserRole.ADMIN } as never,
    );
    expect(assistant.query).toHaveBeenCalledWith("quantos atletas?", {
      id: "u1",
      role: UserRole.ADMIN,
    });
    expect(result.answer).toBe("ok");
  });
});
