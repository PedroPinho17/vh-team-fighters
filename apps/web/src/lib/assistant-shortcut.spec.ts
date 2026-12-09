import { describe, expect, it } from "vitest";
import { showAssistantShortcut } from "./assistant-shortcut";

const on = { admin_assistant: true };
const off = { admin_assistant: false };

describe("floating admin assistant shortcut", () => {
  it.each(["SUPER_ADMIN", "ADMIN", "PRESIDENT"])("%s sees it when the module is on", (role) => {
    expect(showAssistantShortcut({ role, modules: on, pathname: "/admin/atletas" })).toBe(true);
  });

  it("EDITOR never sees it", () => {
    expect(showAssistantShortcut({ role: "EDITOR", modules: on, pathname: "/admin/home" })).toBe(false);
  });

  it.each(["NONE", undefined, "HACKER"])("%s never sees it", (role) => {
    expect(showAssistantShortcut({ role, modules: on, pathname: "/admin" })).toBe(false);
  });

  it("hidden when the admin_assistant module is off", () => {
    expect(showAssistantShortcut({ role: "SUPER_ADMIN", modules: off, pathname: "/admin" })).toBe(false);
  });

  it("hidden on the assistant page itself", () => {
    expect(showAssistantShortcut({ role: "ADMIN", modules: on, pathname: "/admin/assistente" })).toBe(false);
    expect(showAssistantShortcut({ role: "ADMIN", modules: on, pathname: "/admin/assistente/x" })).toBe(false);
    expect(showAssistantShortcut({ role: "ADMIN", modules: on, pathname: "/admin/assistentes" })).toBe(true);
  });
});