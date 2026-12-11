import { describe, expect, it, vi } from "vitest";
import { HttpException, HttpStatus } from "@nestjs/common";
import { LlmError } from "../llm/llm.service";
import { UserRole } from "@vh/database";
import { ASSISTANT_RATE_LIMITED, AdminAssistantService, SYSTEM_PROMPT, systemPromptFor } from "./admin-assistant.service";

describe("AdminAssistantService", () => {
  function buildService(overrides?: {
    auditRecord?: ReturnType<typeof vi.fn>;
    tools?: Record<string, unknown>;
  }) {
    const llm = {
      assertConfigured: vi.fn(),
      chatWithTools: vi.fn(),
    };
    const tools = {
      listToolDefinitions: vi.fn().mockResolvedValue([{ type: "function", function: { name: "x" } }]),
      execute: vi.fn().mockResolvedValue({
        forLlm: { count: 1 },
        table: {
          title: "Em atraso",
          columns: ["Nome"],
          rows: [{ Nome: "Ana" }],
        },
      }),
      ...overrides?.tools,
    };
    const audit = { record: overrides?.auditRecord ?? vi.fn() };
    const redis = { client: null };

    llm.chatWithTools.mockImplementation(
      async (opts: {
        executeTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
        tools: unknown[];
      }) => {
        expect(opts.tools.length).toBeGreaterThan(0);
        await opts.executeTool("listOverdueMembers", {});
        return { answer: "Há 3 em atraso.", toolsUsed: ["listOverdueMembers"], rounds: 1 };
      },
    );

    const service = new AdminAssistantService(
      llm as never,
      tools as never,
      audit as never,
      redis as never,
    );
    service.onModuleInit();
    return { service, llm, tools, audit };
  }

  it("writes audit metadata without PII and records tools", async () => {
    const { service, audit } = buildService();
    const result = await service.query("quem está em atraso?", {
      id: "admin1",
      role: UserRole.ADMIN,
    });

    expect(result.tables).toHaveLength(1);
    expect(result.answer).toBe("Há 3 em atraso.");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_ASSISTANT_QUERY",
        entityType: "AdminAssistant",
        metadata: expect.objectContaining({
          questionLength: "quem está em atraso?".length,
          toolsUsed: ["listOverdueMembers"],
          rowCount: 1,
        }),
      }),
    );
    const meta = audit.record.mock.calls[0][0].metadata;
    expect(JSON.stringify(meta)).not.toMatch(/email|phone|nif/i);
  });

  it("never sends real names to the model and restores them in the answer (round-trip)", async () => {
    const execute = vi.fn(async (name: string, args: Record<string, unknown>) => {
      if (name === "getMemberStatus") {
        return {
          forLlm: { query: args.name, matches: [{ name: "Ana Silva", status: "ACTIVE" }] },
          table: { title: "Membros", columns: ["Nome"], rows: [{ Nome: "Ana Silva" }] },
        };
      }
      return {
        forLlm: { count: 2, items: [{ name: "Ana Silva" }, { name: "Bruno Costa" }] },
        table: {
          title: "Em atraso",
          columns: ["Nome"],
          rows: [{ Nome: "Ana Silva" }, { Nome: "Bruno Costa" }],
        },
      };
    });
    const { service, llm } = buildService({ tools: { execute } });
    const seenByModel: unknown[] = [];
    llm.chatWithTools.mockImplementation(
      async (opts: {
        system: string;
        executeTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
      }) => {
        expect(opts.system).toContain("Atleta #1");
        seenByModel.push(await opts.executeTool("listOverdueMembers", {}));
        // The model follows up on a person using the alias it was given.
        seenByModel.push(await opts.executeTool("getMemberStatus", { name: "Atleta #1" }));
        return {
          answer: "Atleta #1 e Atleta #2 estão em atraso.",
          toolsUsed: ["listOverdueMembers", "getMemberStatus"],
          rounds: 2,
        };
      },
    );

    const result = await service.query("quem está em atraso?", { id: "admin1", role: UserRole.ADMIN });

    const sent = JSON.stringify(seenByModel);
    expect(sent).not.toContain("Ana Silva");
    expect(sent).not.toContain("Bruno Costa");
    expect(seenByModel[0]).toEqual({ count: 2, items: [{ name: "Atleta #1" }, { name: "Atleta #2" }] });
    expect(seenByModel[1]).toEqual({ query: "Atleta #1", matches: [{ name: "Atleta #1", status: "ACTIVE" }] });
    // The tool itself searched by the real name.
    expect(execute).toHaveBeenCalledWith("getMemberStatus", { name: "Ana Silva" }, UserRole.ADMIN);
    expect(result.answer).toBe("Ana Silva e Bruno Costa estão em atraso.");
    expect(result.tables[0].rows).toEqual([{ Nome: "Ana Silva" }, { Nome: "Bruno Costa" }]);
  });

  it("answers 429 with a pt-PT message and a machine-readable code when the per-user limit is hit", async () => {
    const { service } = buildService();
    (service as unknown as { limiter: { allow: () => Promise<boolean> } }).limiter = {
      allow: async () => false,
    };
    const error = await service.query("quem está em atraso?", { id: "admin1", role: UserRole.ADMIN }).catch((e) => e);
    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({
      statusCode: 429,
      message: ASSISTANT_RATE_LIMITED,
      code: "RATE_LIMITED",
    });
  });

  it("lets the missing-key 503 and typed provider errors reach the client unchanged", async () => {
    const { service, llm } = buildService();
    llm.assertConfigured.mockImplementation(() => {
      throw new HttpException("Assistente de IA não configurado (LLM_API_KEY em falta).", 503);
    });
    await expect(service.query("olá clube", { id: "a", role: UserRole.ADMIN })).rejects.toMatchObject({ status: 503 });

    llm.assertConfigured.mockReset();
    llm.chatWithTools.mockRejectedValue(
      new LlmError("LLM_RATE_LIMITED", "demasiados pedidos", HttpStatus.TOO_MANY_REQUESTS, true),
    );
    const error = await service.query("olá clube", { id: "a", role: UserRole.ADMIN }).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: "LLM_RATE_LIMITED" });
  });

  it("keeps the privacy, permission and tool rules while asking for short, concrete answers", () => {
    for (const prompt of [SYSTEM_PROMPT, systemPromptFor("ADMIN")]) {
      expect(prompt).toMatch(/Nunca inventes números, nomes ou estados/);
      expect(prompt).toMatch(/Só podes responder com base nos resultados das ferramentas/);
      expect(prompt).toMatch(/pseudónimos/);
      expect(prompt).toMatch(/2 ou mais itens/);
      expect(prompt).toMatch(/várias partes/);
      expect(prompt).toMatch(/Nunca uses emojis/);
    }
    const editor = systemPromptFor("EDITOR");
    expect(editor).toMatch(/És um editor de conteúdos/);
    expect(editor).toMatch(/2 ou mais itens/);
  });

  it("soft-fails AuditLog errors without breaking the response", async () => {
    const auditRecord = vi.fn().mockRejectedValue(new Error("db down"));
    const { service } = buildService({ auditRecord });
    const result = await service.query("quem está em atraso?", {
      id: "admin1",
      role: UserRole.ADMIN,
    });
    expect(result.answer).toBe("Há 3 em atraso.");
    expect(result.tables).toHaveLength(1);
    expect(auditRecord).toHaveBeenCalled();
  });
});
