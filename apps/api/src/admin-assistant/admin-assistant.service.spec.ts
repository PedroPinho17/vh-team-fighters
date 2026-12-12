import { describe, expect, it, vi } from "vitest";
import { HttpException, HttpStatus } from "@nestjs/common";
import { LlmError } from "../llm/llm.service";
import { UserRole } from "@vh/database";
import { ASSISTANT_RATE_LIMITED, AdminAssistantService, SYSTEM_PROMPT, systemPromptFor } from "./admin-assistant.service";

describe("AdminAssistantService", () => {
  function buildService(overrides?: {
    auditRecord?: ReturnType<typeof vi.fn>;
    tools?: Record<string, unknown>;
    sql?: Record<string, unknown>;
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
    const sql = overrides?.sql ?? { accessForRole: vi.fn().mockResolvedValue(null) };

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
      sql as never,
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

  describe("consultar_dados", () => {
    const ACCESS = { scope: "admin", schema: "assistant_admin", dbRole: "vh_assistant_admin", views: [] };

    function sqlMock(execute = vi.fn()) {
      return {
        accessForRole: vi.fn().mockResolvedValue(ACCESS),
        toolDefinition: vi.fn().mockReturnValue({ type: "function", function: { name: "consultar_dados" } }),
        loadKnownNames: vi.fn().mockResolvedValue({ size: 1 }),
        execute,
      };
    }

    it("offers the tool, runs it, flags made-up numbers and audits the SQL", async () => {
      const execute = vi.fn().mockResolvedValue({
        forLlm: { colunas: ["total"], linhas: [{ total: 42 }] },
        table: { title: "Total", columns: ["total"], rows: [{ total: 42 }], sql: "SELECT 42", truncated: false },
        audit: { sql: "SELECT 42", ok: true, rows: 1, views: ["atletas"] },
      });
      const sql = sqlMock(execute);
      const { service, llm, audit } = buildService({ sql });
      llm.chatWithTools.mockImplementation(
        async (opts: { system: string; tools: Array<{ function: { name: string } }>; executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
          expect(opts.tools.map((t) => t.function.name)).toContain("consultar_dados");
          expect(opts.system).toContain("consultar_dados");
          await opts.executeTool("consultar_dados", { sql: "SELECT 42", titulo: "Total" });
          return { answer: "São 42 atletas, mais 17 inscritos.", toolsUsed: ["consultar_dados"], rounds: 1 };
        },
      );
      const result = await service.query("quantos atletas?", { id: "a1", role: UserRole.ADMIN });
      expect(sql.accessForRole).toHaveBeenCalledWith(UserRole.ADMIN);
      expect(result.tables[0]).toMatchObject({ sql: "SELECT 42" });
      expect(result.numbersUnverified).toEqual(["17"]);
      const meta = audit.record.mock.calls[0][0].metadata;
      expect(meta.sql).toEqual([{ sql: "SELECT 42", ok: true, rows: 1, views: ["atletas"] }]);
      expect(meta.sqlScope).toBe("vh_assistant_admin");
      expect(meta.numbersUnverified).toEqual(["17"]);
    });

    it("stops after the per-question query limit", async () => {
      const execute = vi.fn().mockResolvedValue({ forLlm: { erro: "x" }, audit: { sql: "x", ok: false, error: "x" } });
      const sql = sqlMock(execute);
      const { service, llm } = buildService({ sql });
      const replies: unknown[] = [];
      llm.chatWithTools.mockImplementation(async (opts: { executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
        for (let i = 0; i < 6; i++) replies.push(await opts.executeTool("consultar_dados", { sql: "x" }));
        return { answer: "Não consegui.", toolsUsed: ["consultar_dados"], rounds: 6 };
      });
      const result = await service.query("x?", { id: "a1", role: UserRole.ADMIN });
      expect(execute).toHaveBeenCalledTimes(4);
      expect(sql.loadKnownNames).toHaveBeenCalledTimes(1);
      expect(replies.at(-1)).toEqual({ erro: expect.stringContaining("Limite") });
      expect(result.numbersUnverified).toBeUndefined();
    });

    it("refuses the tool when the role has no SQL access, and does not offer it", async () => {
      const { service, llm } = buildService();
      llm.chatWithTools.mockImplementation(
        async (opts: { system: string; tools: Array<{ function: { name: string } }>; executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
          expect(opts.tools.map((t) => t.function.name)).not.toContain("consultar_dados");
          expect(opts.system).not.toContain("consultar_dados");
          return opts.executeTool("consultar_dados", { sql: "SELECT 1" });
        },
      );
      await expect(service.query("x?", { id: "a1", role: UserRole.ADMIN })).rejects.toThrow();
    });

    it("systemPromptFor adds the SQL rules only when asked", () => {
      expect(systemPromptFor(UserRole.ADMIN, true)).toContain("consultar_dados");
      expect(systemPromptFor(UserRole.ADMIN)).not.toContain("consultar_dados");
    });
  });
});
