import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { AdminAssistantController } from "./admin-assistant.controller";
import { AdminAssistantService } from "./admin-assistant.service";
import { ASSISTANT_VIEWS_MAX, AssistantQueryDto, normalizeViewNames } from "./admin-assistant.dto";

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
    expect(assistant.query).toHaveBeenCalledWith(
      "quantos atletas?",
      { id: "u1", role: UserRole.ADMIN },
      undefined,
    );
    expect(result.answer).toBe("ok");
  });

  it("forwards the tables chosen for the question", async () => {
    assistant.query.mockResolvedValue({ answer: "ok", toolsUsed: [], tables: [], generatedAt: "x" });
    await controller.query(
      { question: "quanto falta?", views: ["cobrancas"] },
      { id: "u1", role: UserRole.SUPER_ADMIN } as never,
    );
    expect(assistant.query).toHaveBeenCalledWith(
      "quanto falta?",
      { id: "u1", role: UserRole.SUPER_ADMIN },
      ["cobrancas"],
    );
  });
});

describe("AssistantQueryDto", () => {
  // Same options as main.ts.
  const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });
  const parse = (body: unknown) =>
    pipe.transform(body, { type: "body", metatype: AssistantQueryDto }) as Promise<AssistantQueryDto>;
  const messages = async (body: unknown): Promise<string[]> => {
    try {
      await parse(body);
      return [];
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      return ((error as BadRequestException).getResponse() as { message: string[] }).message;
    }
  };

  it("accepts a question without tables (all allowed tables)", async () => {
    const dto = await parse({ question: "  quantos atletas?  " });
    expect(dto.question).toBe("quantos atletas?");
    expect(dto.views).toBeUndefined();
  });

  it("trims and removes repeated or blank table names", async () => {
    const dto = await parse({ question: "quanto falta?", views: [" cobrancas ", "cobrancas", "", "atletas"] });
    expect(dto.views).toEqual(["cobrancas", "atletas"]);
  });

  it("refuses a non-list, non-text names, long names and too many, in pt-PT", async () => {
    expect(await messages({ question: "ok?", views: "cobrancas" })).toContain(
      "As tabelas escolhidas devem ser uma lista.",
    );
    expect(await messages({ question: "ok?", views: [1] })).toContain("Cada tabela escolhida deve ser um nome.");
    expect(await messages({ question: "ok?", views: ["x".repeat(81)] })).toContain(
      "O nome de uma tabela não pode exceder 80 caracteres.",
    );
    const many = Array.from({ length: ASSISTANT_VIEWS_MAX + 1 }, (_, i) => `v${i}`);
    expect(await messages({ question: "ok?", views: many })).toContain(
      `Escolhe no máximo ${ASSISTANT_VIEWS_MAX} tabelas.`,
    );
  });

  it("normalizeViewNames leaves anything that is not a list for the validators", () => {
    expect(normalizeViewNames("x")).toBe("x");
    expect(normalizeViewNames([2, " a", "a"])).toEqual([2, "a"]);
  });
});
