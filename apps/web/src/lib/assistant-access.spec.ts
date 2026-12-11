import { describe, expect, it } from "vitest";
import {
  draftChanged,
  draftFromScope,
  newlySensitive,
  regularColumnsState,
  setAllColumns,
  setColumn,
  setViewEnabled,
  type AccessScope,
} from "./assistant-access";

const view = {
  name: "atletas",
  description: "Atletas.",
  enabled: true,
  modules: [],
  activeNow: true,
  columns: [
    { name: "nome", description: "", sensitive: false, enabled: true },
    { name: "email", description: "", sensitive: true, enabled: true },
    { name: "nif", description: "", sensitive: true, enabled: false },
  ],
};
const scope: AccessScope = { key: "ADMIN", hasAccess: true, dbRole: "r", schema: "s", views: [view, { ...view, name: "off", enabled: false }] };

describe("assistant access drafts", () => {
  it("starts from what is saved and notices changes", () => {
    const draft = draftFromScope(scope);
    expect(draft[0]).toEqual({ name: "atletas", enabled: true, columns: ["nome", "email"] });
    expect(draftChanged(scope, draft)).toBe(false);
    expect(draftChanged(scope, setViewEnabled(draft, "atletas", false))).toBe(true);
    expect(draftChanged(scope, [{ ...draft[0]!, columns: ["email", "nome"] }, draft[1]!])).toBe(false);
    expect(draftChanged(scope, draft.slice(0, 1))).toBe(true);
  });

  it("lists only personal data newly switched on, on enabled views", () => {
    let draft = draftFromScope(scope);
    expect(newlySensitive(scope, draft)).toEqual([]);
    draft = setColumn(draft, "atletas", "nif", true);
    expect(newlySensitive(scope, draft)).toEqual(["atletas.nif"]);
    draft = setColumn(draft, "off", "nif", true);
    expect(newlySensitive(scope, draft)).toEqual(["atletas.nif"]);
    expect(newlySensitive(scope, setViewEnabled(draft, "off", true))).toEqual(["atletas.nif", "off.email", "off.nif"]);
    expect(setColumn(draft, "atletas", "nif", true)).toEqual(draft);
    expect(setColumn(draft, "atletas", "nif", false)[0]!.columns).toEqual(["nome", "email"]);
  });

  it("select all switches on regular columns only, keeps personal ones already on; none clears all", () => {
    const draft = [{ name: "atletas", enabled: true, columns: ["email"] }, { name: "x", enabled: true, columns: ["a"] }];
    expect(setAllColumns(draft, view, true)[0]!.columns).toEqual(["nome", "email"]);
    expect(setAllColumns(draft, view, true)[1]).toEqual(draft[1]);
    expect(setAllColumns(draft, view, false)[0]!.columns).toEqual([]);
    expect(regularColumnsState(view, { name: "atletas", enabled: true, columns: ["nome"] })).toEqual({ allSelected: true, noneSelected: false });
    expect(regularColumnsState(view, undefined)).toEqual({ allSelected: false, noneSelected: true });
  });
});
