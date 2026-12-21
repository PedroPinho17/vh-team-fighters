import { describe, expect, it, vi } from "vitest";
import { HttpException, HttpStatus } from "@nestjs/common";
import { LlmError } from "../llm/llm.service";
import { KnownNames } from "./pseudonyms";
import { UserRole } from "@vh/database";
import {
  ASSISTANT_NAMES_UNAVAILABLE,
  ASSISTANT_RATE_LIMITED,
  ASSISTANT_VIEWS_NOT_ALLOWED,
  AdminAssistantService,
  DOCS_LIMIT_REACHED,
  SYSTEM_PROMPT,
  narrowSqlAccess,
  reasoningEffortFor,
  systemPromptFor,
} from "./admin-assistant.service";

describe("AdminAssistantService", () => {
  function buildService(overrides?: {
    auditRecord?: ReturnType<typeof vi.fn>;
    tools?: Record<string, unknown>;
    sql?: Record<string, unknown>;
    documents?: Record<string, unknown>;
    llmModel?: string;
  }) {
    const llm = {
      assertConfigured: vi.fn(),
      chatWithTools: vi.fn(),
      model: overrides?.llmModel,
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
    const sql = {
      accessForRole: vi.fn().mockResolvedValue(null),
      loadKnownNames: vi.fn().mockResolvedValue(new KnownNames([])),
      ...overrides?.sql,
    };
    const documents = overrides?.documents ?? { hasDocuments: vi.fn().mockResolvedValue(false), search: vi.fn() };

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
      documents as never,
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
      expect(prompt).toMatch(/frase de resumo com os números principais em \*\*negrito\*\*/);
    }
    const editor = systemPromptFor("EDITOR");
    expect(editor).toMatch(/És um editor de conteúdos/);
    expect(editor).toMatch(/2 ou mais itens/);
  });

  it("asks gpt-oss models for low reasoning effort, like the public chat; other models get none", async () => {
    expect(reasoningEffortFor("openai/gpt-oss-120b")).toBe("low");
    expect(reasoningEffortFor("OpenAI/GPT-OSS-20b")).toBe("low");
    expect(reasoningEffortFor("llama-3.3-70b-versatile")).toBeUndefined();
    expect(reasoningEffortFor(undefined)).toBeUndefined();

    const gptOss = buildService({ llmModel: "openai/gpt-oss-120b" });
    await gptOss.service.query("x?", { id: "a1", role: UserRole.ADMIN });
    expect(gptOss.llm.chatWithTools.mock.calls[0]![0].reasoningEffort).toBe("low");

    const llama = buildService({ llmModel: "llama-3.3-70b-versatile" });
    await llama.service.query("x?", { id: "a1", role: UserRole.ADMIN });
    expect(llama.llm.chatWithTools.mock.calls[0]![0].reasoningEffort).toBeUndefined();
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

  it("sends the question with pseudonyms and maps tool text by value too", async () => {
    const known = new KnownNames(["Ana Silva", "Carla Mendes"]);
    const { service, llm, tools } = buildService({
      sql: { loadKnownNames: vi.fn().mockResolvedValue(known) },
      tools: {
        execute: vi.fn().mockResolvedValue({ forLlm: { nota: "Encarregada: CARLA MENDES" } }),
      },
    });
    const seen: unknown[] = [];
    llm.chatWithTools.mockImplementation(
      async (opts: { user: string; executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
        seen.push(opts.user, await opts.executeTool("listOverdueMembers", { name: "Atleta #1" }));
        return { answer: "Atleta #1 e Atleta #2.", toolsUsed: ["listOverdueMembers"], rounds: 1 };
      },
    );
    const result = await service.query("A ana silva paga?", { id: "a1", role: UserRole.ADMIN });
    expect(seen).toEqual(["A Atleta #1 paga?", { nota: "Encarregada: Atleta #2" }]);
    // Aliases given back by the model reach the tools as the real name.
    expect(tools.execute).toHaveBeenCalledWith("listOverdueMembers", { name: "Ana Silva" }, UserRole.ADMIN);
    expect(result.answer).toBe("Ana Silva e Carla Mendes.");
  });

  it("refuses the question when the names cannot be loaded (never sends it unprotected)", async () => {
    const { service, llm } = buildService({ sql: { loadKnownNames: vi.fn().mockRejectedValue(new Error("db down")) } });
    await expect(service.query("A Ana Silva paga?", { id: "a1", role: UserRole.ADMIN })).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: ASSISTANT_NAMES_UNAVAILABLE,
    });
    expect(llm.chatWithTools).not.toHaveBeenCalled();
  });

  describe("consultar_dados", () => {
    const ACCESS = { scope: "admin", schema: "assistant_admin", dbRole: "vh_assistant_admin", views: [] };

    function sqlMock(execute = vi.fn()) {
      return {
        accessForRole: vi.fn().mockResolvedValue(ACCESS),
        toolDefinition: vi.fn().mockReturnValue({ type: "function", function: { name: "consultar_dados" } }),
        loadKnownNames: vi.fn().mockResolvedValue(new KnownNames(["Zé Ninguém"])),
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

    describe("tables chosen for the question", () => {
      const view = (name: string) => ({ name, description: name, columns: { id: "id" } });
      const WIDE = { ...ACCESS, views: [view("atletas"), view("cobrancas"), view("pagamentos")] };

      it("narrowSqlAccess keeps only allowed views that were chosen, never adds one", () => {
        const narrowed = narrowSqlAccess(WIDE as never, ["cobrancas", "utilizadores", "atletas"]);
        expect(narrowed!.views.map((v) => v.name)).toEqual(["atletas", "cobrancas"]);
        expect(narrowed).toMatchObject({ scope: "admin", schema: "assistant_admin", dbRole: "vh_assistant_admin" });
        expect(narrowSqlAccess(WIDE as never, undefined)).toBe(WIDE);
        expect(narrowSqlAccess(WIDE as never, [])).toBe(WIDE);
        expect(narrowSqlAccess(null, undefined)).toBeNull();
      });

      it.each([
        ["only names the role cannot read", WIDE, ["utilizadores", "atletas_contactos"]],
        ["a role with no SQL access at all", null, ["atletas"]],
      ])("answers 400 in pt-PT for %s (never widens to every view)", (_label, access, views) => {
        const error = (() => {
          try {
            narrowSqlAccess(access as never, views);
          } catch (e) {
            return e as HttpException;
          }
        })();
        expect(error).toBeInstanceOf(HttpException);
        expect(error!.getStatus()).toBe(HttpStatus.BAD_REQUEST);
        expect(error!.getResponse()).toEqual({ statusCode: 400, message: ASSISTANT_VIEWS_NOT_ALLOWED, code: "VIEWS_NOT_ALLOWED" });
      });

      it("describes and runs SQL over the chosen tables only, and audits the choice", async () => {
        const execute = vi.fn().mockResolvedValue({ forLlm: { linhas: [] }, audit: { sql: "x", ok: true, rows: 0 } });
        const sql = { ...sqlMock(execute), accessForRole: vi.fn().mockResolvedValue(WIDE) };
        const { service, llm, audit } = buildService({ sql });
        llm.chatWithTools.mockImplementation(async (opts: { executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
          await opts.executeTool("consultar_dados", { sql: "SELECT id FROM cobrancas" });
          return { answer: "Feito.", toolsUsed: ["consultar_dados"], rounds: 1 };
        });
        await service.query("quanto falta?", { id: "a1", role: UserRole.ADMIN }, ["cobrancas", "eventos"]);
        const described = sql.toolDefinition.mock.calls[0]![0];
        expect(described.views.map((v: { name: string }) => v.name)).toEqual(["cobrancas"]);
        expect(execute.mock.calls[0]![1]).toBe(described);
        expect(audit.record.mock.calls[0][0].metadata.viewsChosen).toEqual(["cobrancas"]);
      });

      it("refuses before calling the model when nothing chosen is allowed", async () => {
        const sql = { ...sqlMock(), accessForRole: vi.fn().mockResolvedValue(WIDE) };
        const { service, llm } = buildService({ sql });
        await expect(service.query("x?", { id: "a1", role: UserRole.ADMIN }, ["nao_existe"])).rejects.toMatchObject({
          response: { code: "VIEWS_NOT_ALLOWED", message: ASSISTANT_VIEWS_NOT_ALLOWED },
        });
        expect(llm.chatWithTools).not.toHaveBeenCalled();
        expect(sql.toolDefinition).not.toHaveBeenCalled();
      });

      it("without a choice every allowed view is offered and nothing is audited about it", async () => {
        const sql = { ...sqlMock(), accessForRole: vi.fn().mockResolvedValue(WIDE) };
        const { service, audit } = buildService({ sql });
        await service.query("x?", { id: "a1", role: UserRole.ADMIN });
        expect(sql.toolDefinition.mock.calls[0]![0]).toBe(WIDE);
        expect(audit.record.mock.calls[0][0].metadata.viewsChosen).toBeUndefined();
      });
    });

    it("systemPromptFor gives today's date and filters relative dates in SQL", () => {
      const prompt = systemPromptFor(UserRole.ADMIN, true, false, new Date("2026-12-14T10:00:00Z"));
      expect(prompt).toContain("Hoje é segunda-feira, 2026-12-14");
      expect(prompt).toContain("Nunca apresentes como próximo algo com data anterior a hoje");
      expect(prompt).toContain("data >= current_date");
    });

    it("systemPromptFor adds the SQL rules only when asked", () => {
      expect(systemPromptFor(UserRole.ADMIN, true)).toContain("consultar_dados");
      expect(systemPromptFor(UserRole.ADMIN)).not.toContain("consultar_dados");
    });
  });

  describe("documents (procurar_documentos)", () => {
    const HIT = {
      documentId: "d1",
      name: "Regulamento Interno",
      pageNumber: 3,
      content: "As quotas pagam-se até dia 8. Ana Silva é a tesoureira.",
      excerpt: null,
    };

    function withDocs(answer: string, calls = 1) {
      const documents = { hasDocuments: vi.fn().mockResolvedValue(true), search: vi.fn().mockResolvedValue([HIT]) };
      const sql = {
        accessForRole: vi.fn().mockResolvedValue(null),
        loadKnownNames: vi.fn().mockResolvedValue(new KnownNames(["Ana Silva"])),
      };
      const ctx = buildService({ documents, sql });
      const seen: unknown[] = [];
      ctx.llm.chatWithTools.mockImplementation(
        async (opts: { system: string; tools: Array<{ function: { name: string } }>; executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
          seen.push(opts.system, opts.tools.map((t) => t.function.name));
          for (let i = 0; i < calls; i += 1) seen.push(await opts.executeTool("procurar_documentos", { pesquisa: "quotas" }));
          return { answer, toolsUsed: ["procurar_documentos"], rounds: 1 };
        },
      );
      return { ...ctx, documents, sql, seen };
    }

    it("offers the tool, searches internal documents and returns the cited pages", async () => {
      const { service, documents, seen, audit } = withDocs("Pagam-se até dia 8 (Regulamento Interno, p. 3).");
      const result = await service.query("quando se pagam as quotas?", { id: "a1", role: UserRole.ADMIN });
      expect(seen[0]).toMatch(/procurar_documentos/);
      expect(seen[1]).toContain("procurar_documentos");
      expect(documents.search).toHaveBeenCalledWith("quotas", "internal");
      expect(JSON.stringify(seen[2])).not.toContain("Ana Silva");
      expect(JSON.stringify(seen[2])).toContain("Regulamento Interno");
      expect(result.sources).toEqual([
        { documentId: "d1", title: "Regulamento Interno", page: 3, url: "/api/admin/assistant/documents/d1/file#page=3" },
      ]);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ metadata: expect.objectContaining({ documentSearches: 1, documentsCited: 1 }) }),
      );
    });

    it("caps the searches per question and leaves sources out when nothing is cited", async () => {
      const { service, documents, seen } = withDocs("Não encontrei essa informação.", 4);
      const result = await service.query("x?", { id: "a1", role: UserRole.ADMIN });
      expect(documents.search).toHaveBeenCalledTimes(3);
      expect(seen.at(-1)).toEqual({ erro: DOCS_LIMIT_REACHED });
      expect(result.sources).toBeUndefined();
    });

    it("never runs the search when there are no documents", async () => {
      const { service } = buildService();
      const documents = { hasDocuments: vi.fn().mockResolvedValue(false), search: vi.fn() };
      const ctx = buildService({ documents });
      ctx.llm.chatWithTools.mockImplementation(async (opts: { executeTool: (n: string, a: Record<string, unknown>) => Promise<unknown> }) => {
        expect(await opts.executeTool("procurar_documentos", { pesquisa: "x" })).toEqual({ erro: "Ferramenta indisponível." });
        return { answer: "ok", toolsUsed: [], rounds: 1 };
      });
      await ctx.service.query("x?", { id: "a1", role: UserRole.ADMIN });
      expect(documents.search).not.toHaveBeenCalled();
      expect(service).toBeDefined();
    });

    it("adds the documents rules to the prompt only when asked", () => {
      expect(systemPromptFor("ADMIN", false, true)).toMatch(/procurar_documentos/);
      expect(systemPromptFor("ADMIN", false, false)).not.toMatch(/procurar_documentos/);
    });
  });
});
