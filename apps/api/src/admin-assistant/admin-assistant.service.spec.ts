import { describe, expect, it, vi } from "vitest";
import { UserRole } from "@vh/database";
import { AdminAssistantService } from "./admin-assistant.service";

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
