import { describe, expect, it } from "vitest";
import { pageAfterRemoval, removalOutcome, savedMessage, withHighlightedRow } from "./members-list";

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
  });

  it("tells archive from delete by the DELETE response", () => {
    expect(removalOutcome({ ok: true })).toBe("deleted");
    expect(removalOutcome({ id: "a", status: "LEFT" })).toBe("archived");
  });
});
