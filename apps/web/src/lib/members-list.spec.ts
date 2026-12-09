import { describe, expect, it } from "vitest";
import {
  asDetailList,
  asOpenDebtCents,
  memberEstadoEmptyTitle,
  memberEstadoToParam,
  memberExportFallbackName,
  memberExportPath,
  memberListQuery,
  parseMemberEstadoParam,
  pageAfterRemoval,
  removalOutcome,
  savedMessage,
  toggleModalityId,
  withHighlightedRow,
} from "./members-list";

const ana = { id: "a", fullName: "Ana" };
const rui = { id: "r", fullName: "Rui" };

describe("instant list refresh", () => {
  it("pins a just-created member that is not on the current page", () => {
    expect(withHighlightedRow([rui], ana)).toEqual([ana, rui]);
  });

  it("does not duplicate a member already on the page", () => {
    expect(withHighlightedRow([ana, rui], { ...ana, fullName: "Ana (old)" })).toEqual([ana, rui]);
  });

  it("no highlight → page unchanged", () => {
    const items = [ana];
    expect(withHighlightedRow(items, null)).toBe(items);
  });

  it("steps back a page when the last row of a page was removed", () => {
    expect(pageAfterRemoval(3, 0)).toBe(2);
    expect(pageAfterRemoval(3, 4)).toBe(3);
    expect(pageAfterRemoval(1, 0)).toBe(1);
  });

  it("pt-PT confirmation banners", () => {
    expect(savedMessage("athlete", "created", "Ana")).toBe("Atleta «Ana» criado e destacado na lista.");
    expect(savedMessage("member", "created", "Rui")).toMatch(/^Sócio «Rui» criado/);
    expect(savedMessage("member", "updated", "Rui")).toBe("Alterações a «Rui» guardadas.");
    expect(savedMessage("athlete", "archived", "Ana")).toMatch(/arquivado/);
    expect(savedMessage("athlete", "deleted", "Ana")).toBe("«Ana» removido.");
    expect(savedMessage("athlete", "permanentlyDeleted", "Ana")).toBe(
      "«Ana» foi eliminado definitivamente.",
    );
  });

  it("tells archive from delete by the DELETE response", () => {
    expect(removalOutcome({ ok: true })).toBe("deleted");
    expect(removalOutcome({ id: "a", status: "LEFT" })).toBe("archived");
  });
});

describe("estado URL filter (Atletas / Inscritos)", () => {
  it("defaults to Ativo when the param is missing or unknown", () => {
    expect(parseMemberEstadoParam(null)).toBe("ACTIVE");
    expect(parseMemberEstadoParam(undefined)).toBe("ACTIVE");
    expect(parseMemberEstadoParam("")).toBe("ACTIVE");
    expect(parseMemberEstadoParam("xyz")).toBe("ACTIVE");
  });

  it("maps ativo / pausa / saiu / todos", () => {
    expect(parseMemberEstadoParam("ativo")).toBe("ACTIVE");
    expect(parseMemberEstadoParam("PAUSA")).toBe("PAUSED");
    expect(parseMemberEstadoParam("saiu")).toBe("LEFT");
    expect(parseMemberEstadoParam("todos")).toBe("");
  });

  it("round-trips the select value into the URL slug", () => {
    expect(memberEstadoToParam("ACTIVE")).toBe("ativo");
    expect(memberEstadoToParam("PAUSED")).toBe("pausa");
    expect(memberEstadoToParam("LEFT")).toBe("saiu");
    expect(memberEstadoToParam("")).toBe("todos");
  });

  it("puts status in list and export queries when Ativo is selected", () => {
    expect(
      memberListQuery({
        type: "athlete",
        page: 1,
        limit: 50,
        period: "2026-12",
        paymentStatus: "all",
        status: "ACTIVE",
      }),
    ).toContain("status=ACTIVE");
    expect(
      memberExportPath({
        format: "csv",
        type: "athlete",
        period: "2026-12",
        paymentStatus: "all",
        status: "ACTIVE",
      }),
    ).toContain("status=ACTIVE");
  });

  it("explains an empty Ativo list in pt-PT", () => {
    expect(memberEstadoEmptyTitle("ACTIVE", "atletas")).toMatch(/Não há atletas ativos/);
    expect(memberEstadoEmptyTitle("ACTIVE", "inscritos")).toMatch(/Estado do atleta/);
    expect(memberEstadoEmptyTitle("", "inscritos")).toBe("Nenhum atleta com estes filtros.");
  });
});

describe("payment filter and exports", () => {
  it("asks the API for Todos, Pagaram or Em falta in the selected month", () => {
    const all = memberListQuery({
      type: "athlete",
      page: 1,
      limit: 50,
      period: "2026-12",
      paymentStatus: "all",
      search: "ana",
    });
    expect(all).toContain("paymentStatus=all");
    expect(all).toContain("period=2026-12");
    expect(all).toContain("type=athlete");
    expect(
      memberListQuery({
        type: "member",
        page: 2,
        limit: 50,
        period: "2026-12",
        paymentStatus: "paid",
      }),
    ).toContain("paymentStatus=paid");
    expect(
      memberListQuery({
        type: "athlete",
        page: 1,
        limit: 50,
        period: "2026-12",
        paymentStatus: "unpaid",
      }),
    ).toContain("paymentStatus=unpaid");
  });

  it("exports the active filter as CSV or PDF", () => {
    expect(
      memberExportPath({
        format: "pdf",
        type: "athlete",
        period: "2026-12",
        paymentStatus: "paid",
      }),
    ).toBe("/api/admin/members/export?type=athlete&period=2026-12&paymentStatus=paid&format=pdf");
    expect(memberExportFallbackName("athlete", "unpaid", "2026-12", "csv")).toBe(
      "atletas-em-falta-2026-12.csv",
    );
    expect(memberExportFallbackName("athlete", "all", "2026-12", "csv")).toBe(
      "atletas-todos-2026-12.csv",
    );
    expect(memberExportFallbackName("member", "paid", "2026-12", "pdf")).toBe(
      "socios-pagantes-2026-12.pdf",
    );
  });

  it("toggles modality chips without dropping the others", () => {
    expect(toggleModalityId([], "boxe")).toEqual(["boxe"]);
    expect(toggleModalityId(["boxe"], "kick")).toEqual(["boxe", "kick"]);
    expect(toggleModalityId(["boxe", "kick"], "boxe")).toEqual(["kick"]);
  });

  it("coerces detail lists and open debt from a bad payload", () => {
    expect(asDetailList(1500)).toEqual([]);
    expect(asDetailList(undefined)).toEqual([]);
    expect(asDetailList([{ id: "p1" }])).toEqual([{ id: "p1" }]);
    expect(asOpenDebtCents([{ id: "p1" }])).toBe(0);
    expect(asOpenDebtCents(undefined)).toBe(0);
    expect(asOpenDebtCents(1500)).toBe(1500);
  });
});
