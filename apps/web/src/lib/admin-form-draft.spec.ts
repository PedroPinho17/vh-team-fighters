/** @vitest-environment jsdom */

import { afterEach, describe, expect, it } from "vitest";
import {
  adminDraftKey,
  clearAdminFormDraft,
  readAdminFormDraft,
  writeAdminFormDraft,
} from "./admin-form-draft";

afterEach(() => {
  sessionStorage.clear();
});

describe("admin-form-draft", () => {
  it("writes, reads and clears a draft by screen + id", () => {
    expect(adminDraftKey("people", "new")).toBe("vh-admin-draft:people:new");
    writeAdminFormDraft("people", "new", { form: { name: "Ana" }, photoKey: null });
    expect(readAdminFormDraft<{ form: { name: string } }>("people", "new")).toEqual({
      form: { name: "Ana" },
      photoKey: null,
    });
    clearAdminFormDraft("people", "new");
    expect(readAdminFormDraft("people", "new")).toBeNull();
  });

  it("keeps drafts for different ids separate", () => {
    writeAdminFormDraft("people", "new", { name: "Novo" });
    writeAdminFormDraft("people", "abc", { name: "Editado" });
    expect(readAdminFormDraft<{ name: string }>("people", "new")?.name).toBe("Novo");
    expect(readAdminFormDraft<{ name: string }>("people", "abc")?.name).toBe("Editado");
  });

  it("returns null for invalid JSON", () => {
    sessionStorage.setItem(adminDraftKey("people", "new"), "{not-json");
    expect(readAdminFormDraft("people", "new")).toBeNull();
  });
});
