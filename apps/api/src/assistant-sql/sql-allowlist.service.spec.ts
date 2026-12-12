import { describe, expect, it, vi } from "vitest";
import { BadRequestException } from "@nestjs/common";
import {
  ALLOWLIST_CACHE_MS,
  AssistantSqlAllowlistService,
  SENSITIVE_CONFIRM_REQUIRED,
  scopeCeiling,
  scopeCeilingIgnoringAccess,
} from "./sql-allowlist.service";

function build(initial: Array<{ scope: string; viewName: string; enabled: boolean; columns: string[] }> = []) {
  let stored = [...initial];
  const txRepo = {
    delete: vi.fn(async ({ scope }: { scope: string }) => {
      stored = stored.filter((r) => r.scope !== scope);
    }),
    insert: vi.fn(async (rows: typeof stored) => {
      stored.push(...rows);
    }),
  };
  const tx = { getRepository: () => txRepo };
  const repo = {
    find: vi.fn(async ({ where: { scope } }: { where: { scope: string } }) => stored.filter((r) => r.scope === scope)),
    manager: { transaction: vi.fn(async (fn: (m: unknown) => Promise<void>) => fn(tx)) },
  };
  const audit = { record: vi.fn() };
  const service = new AssistantSqlAllowlistService(repo as never, audit as never);
  return { service, repo, audit, txRepo, stored: () => stored };
}

const ACTOR = { id: "sa1", role: "SUPER_ADMIN" };

describe("scope ceilings", () => {
  it("public is the public views; staff roles their areas; EDITOR falls back to site views", () => {
    expect(scopeCeiling("public").map((v) => v.name)).toContain("pessoas");
    expect(scopeCeiling("ADMIN").map((v) => v.name)).toContain("cobrancas");
    expect(scopeCeiling("EDITOR")).toEqual([]);
    const editor = scopeCeilingIgnoringAccess("EDITOR").map((v) => v.name);
    expect(editor).toContain("eventos");
    expect(editor).not.toContain("cobrancas");
    expect(scopeCeilingIgnoringAccess("ADMIN").map((v) => v.name)).toContain("atletas");
    expect(scopeCeilingIgnoringAccess("public").map((v) => v.name)).toContain("pessoas");
  });
});

describe("AssistantSqlAllowlistService.rows", () => {
  it("caches per scope and reloads after a save (cache invalidation)", async () => {
    const { service, repo } = build([{ scope: "ADMIN", viewName: "planos", enabled: true, columns: ["nome"] }]);
    await service.rows("ADMIN");
    await service.rows("ADMIN");
    expect(repo.find).toHaveBeenCalledTimes(1);
    await service.save("ADMIN", [{ name: "planos", enabled: true, columns: ["nome", "valor_euros"] }], ACTOR, false);
    const rows = await service.rows("ADMIN");
    expect(rows).toEqual([{ viewName: "planos", enabled: true, columns: ["nome", "valor_euros"] }]);
  });

  it("expires the cache after its time", async () => {
    vi.useFakeTimers();
    try {
      const { service, repo } = build();
      await service.rows("public");
      vi.advanceTimersByTime(ALLOWLIST_CACHE_MS + 1);
      await service.rows("public");
      expect(repo.find).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("AssistantSqlAllowlistService.save", () => {
  const rejects = async (p: Promise<unknown>, re: RegExp) => {
    const error = (await p.catch((e: unknown) => e)) as Error;
    expect(error).toBeInstanceOf(BadRequestException);
    expect(String(error.message)).toMatch(re);
  };

  it("refuses unknown scopes, views outside the ceiling and repeated views", async () => {
    const { service } = build();
    await rejects(service.save("MEMBER", [], ACTOR, false), /Âmbito/);
    await rejects(service.save("ADMIN", "x" as never, ACTOR, false), /inválida/);
    await rejects(service.save("ADMIN", [{ name: "Member", enabled: true, columns: ["id"] }], ACTOR, false), /Member/);
    await rejects(service.save("EDITOR", [{ name: "cobrancas", enabled: true, columns: ["id"] }], ACTOR, false), /cobrancas/);
    await rejects(
      service.save("ADMIN", [{ name: "planos", enabled: true, columns: [] }, { name: "planos", enabled: false, columns: [] }], ACTOR, false),
      /repetida/,
    );
  });

  it("refuses columns outside the ceiling and credentials, even through a direct call", async () => {
    const { service } = build();
    await rejects(service.save("ADMIN", [{ name: "atletas", enabled: true, columns: ["fullName"] }], ACTOR, true), /fullName/);
    await rejects(service.save("ADMIN", [{ name: "utilizadores", enabled: true, columns: ["password"] }], ACTOR, true), /password/);
    await rejects(service.save("ADMIN", [{ name: "atletas", enabled: true, columns: [42 as never] }], ACTOR, true), /42/);
  });

  it("the public scope can never get sensitive columns, even through a direct call with confirmation", async () => {
    const { service } = build();
    await rejects(service.save("public", [{ name: "pessoas", enabled: true, columns: ["nif"] }], ACTOR, true), /nif/);
    await rejects(service.save("public", [{ name: "atletas", enabled: true, columns: ["nome"] }], ACTOR, true), /atletas/);
    await rejects(service.save("public", [{ name: "pessoas", enabled: true, columns: ["publicada"] }], ACTOR, true), /publicada/);
  });

  it("switching on a sensitive column needs the explicit confirmation", async () => {
    const { service, audit } = build();
    await rejects(
      service.save("ADMIN", [{ name: "atletas_identificacao", enabled: true, columns: ["id", "nif"] }], ACTOR, false),
      new RegExp(SENSITIVE_CONFIRM_REQUIRED.slice(0, 20)),
    );
    expect(audit.record).not.toHaveBeenCalled();
    await service.save("ADMIN", [{ name: "atletas_identificacao", enabled: true, columns: ["id", "nif"] }], ACTOR, true);
    expect(audit.record.mock.calls[0]![0].metadata.sensitiveTurnedOn).toEqual(["atletas_identificacao.nif"]);
  });

  it("the base views no longer accept the sensitive columns that moved out", async () => {
    const { service } = build();
    await rejects(
      service.save("ADMIN", [{ name: "atletas", enabled: true, columns: ["id", "nif"] }], ACTOR, true),
      /nif não pode ser usada em atletas/,
    );
  });

  it("keeping an already-on sensitive column does not ask again; a switched-off view does not count", async () => {
    const { service } = build([
      { scope: "ADMIN", viewName: "atletas_identificacao", enabled: true, columns: ["id", "nif"] },
    ]);
    await expect(
      service.save("ADMIN", [{ name: "atletas_identificacao", enabled: true, columns: ["id", "nif"] }], ACTOR, false),
    ).resolves.toHaveLength(1);
    await expect(
      service.save("ADMIN", [{ name: "inscricoes_contactos", enabled: false, columns: ["email"] }], ACTOR, false),
    ).resolves.toHaveLength(1);
  });

  it("replaces the scope in one transaction and audit-logs who, before and after", async () => {
    const { service, audit, txRepo, stored } = build([
      { scope: "ADMIN", viewName: "planos", enabled: true, columns: ["nome"] },
      { scope: "public", viewName: "faq", enabled: true, columns: ["pergunta"] },
    ]);
    await service.save("ADMIN", [{ name: "planos", enabled: false, columns: ["nome", "nome"] }], ACTOR, false);
    expect(txRepo.delete).toHaveBeenCalledWith({ scope: "ADMIN" });
    expect(stored()).toEqual([
      { scope: "public", viewName: "faq", enabled: true, columns: ["pergunta"] },
      { scope: "ADMIN", viewName: "planos", enabled: false, columns: ["nome"], updatedByUserId: "sa1" },
    ]);
    const entry = audit.record.mock.calls[0]![0];
    expect(entry).toMatchObject({
      actorUserId: "sa1",
      actorRole: "SUPER_ADMIN",
      action: "ASSISTANT_SQL_ACCESS_UPDATE",
      entityType: "AssistantSqlScopeView",
      entityId: "ADMIN",
      metadata: {
        scope: "ADMIN",
        before: [{ view: "planos", enabled: true, columns: ["nome"] }],
        after: [{ view: "planos", enabled: false, columns: ["nome"] }],
      },
    });
    // The audit row is written inside the same transaction.
    expect(audit.record.mock.calls[0]![1]).toBeDefined();
  });

  it("an empty list switches the whole scope off", async () => {
    const { service, txRepo } = build([{ scope: "EDITOR", viewName: "faq", enabled: true, columns: ["pergunta"] }]);
    await expect(service.save("EDITOR", [], ACTOR, false)).resolves.toEqual([]);
    expect(txRepo.insert).not.toHaveBeenCalled();
  });
});
