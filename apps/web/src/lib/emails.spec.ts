import { describe, expect, it } from "vitest";
import { defaultEmailContent } from "@vh/shared";
import { ADMIN_SECTIONS, filterAdminSections } from "./admin-nav";
import {
  blockSummary,
  contrastLabel,
  duplicateBlock,
  groupTemplates,
  lastEditLabel,
  moveBlock,
  newBlock,
  removeBlock,
  sameContent,
  withIds,
  type EmailTemplateSummary,
} from "./emails";
import { PUBLIC_MODULE_DEFAULTS } from "./modules";

describe("block list helpers", () => {
  const blocks = withIds([
    { type: "heading", text: "A" },
    { type: "paragraph", text: "B" },
    { type: "divider" },
  ]);

  it("moves, duplicates (new id) and removes blocks", () => {
    expect(moveBlock(blocks, 0, 2).map((b) => b.type)).toEqual(["paragraph", "divider", "heading"]);
    expect(moveBlock(blocks, 0, -1)).toBe(blocks);
    const dup = duplicateBlock(blocks, 1);
    expect(dup.map((b) => b.type)).toEqual(["heading", "paragraph", "paragraph", "divider"]);
    expect(dup[2].id).not.toBe(dup[1].id);
    expect(removeBlock(blocks, 1).map((b) => b.type)).toEqual(["heading", "divider"]);
  });

  it("new blocks are empty; buttons start on the email's first link variable", () => {
    expect(newBlock("button", ["link", "link_site"])).toMatchObject({ type: "button", label: "", href: "{link}" });
    expect(newBlock("image")).toMatchObject({ type: "image", key: "", alt: "", maxWidth: 536 });
    expect(newBlock("divider")).toMatchObject({ type: "divider" });
  });

  it("compares content ignoring the local block ids", () => {
    const original = defaultEmailContent("password_reset");
    expect(sameContent({ ...original, blocks: withIds(original.blocks) }, original)).toBe(true);
    expect(sameContent({ ...original, subject: "x" }, original)).toBe(false);
  });

  it("summarises a block for its card", () => {
    expect(blockSummary({ type: "button", label: "Repor palavra-passe", href: "{link}" })).toBe("Botão: Repor palavra-passe");
    expect(blockSummary({ type: "divider" })).toBe("Separador");
  });
});

describe("list", () => {
  const t = (key: string, group: EmailTemplateSummary["group"], customised = false): EmailTemplateSummary => ({
    key: key as EmailTemplateSummary["key"],
    group,
    label: key,
    description: "",
    optional: false,
    customised,
    enabled: true,
    updatedAt: customised ? "2026-12-08T22:30:00Z" : null,
    updatedBy: customised ? "Marta" : null,
  });

  it("groups in the order Pagamentos, Inscrições, Conta, Avisos", () => {
    const groups = groupTemplates([t("n", "notices"), t("a", "account"), t("p", "payments")]);
    expect(groups.map((g) => g.label)).toEqual(["Pagamentos", "Conta", "Avisos"]);
  });

  it("says who edited and when, in Lisbon time", () => {
    expect(lastEditLabel(t("x", "payments"))).toBe("Texto original");
    expect(lastEditLabel(t("x", "payments", true))).toBe("Editado a 08/12/2026, 22:30 por Marta");
  });
});

describe("colour contrast hint", () => {
  it("accepts the club red and refuses light colours", () => {
    expect(contrastLabel("#e11d2e")).toEqual({ ok: true, text: "Bom contraste com o texto branco dos botões (4,8:1)." });
    expect(contrastLabel("#ffd700").ok).toBe(false);
    expect(contrastLabel("#ffd700").text).toMatch(/Escolhe uma cor mais escura \(mínimo 4,5:1\)/);
    expect(contrastLabel("vermelho").ok).toBe(false);
  });
});

describe("menu", () => {
  it("«Emails» is for admins only, in Sistema", () => {
    const hrefs = (role: "SUPER_ADMIN" | "ADMIN" | "EDITOR") => filterAdminSections(ADMIN_SECTIONS, role, PUBLIC_MODULE_DEFAULTS).map((s) => s.href);
    expect(hrefs("ADMIN")).toContain("/admin/emails");
    expect(hrefs("SUPER_ADMIN")).toContain("/admin/emails");
    expect(hrefs("EDITOR")).not.toContain("/admin/emails");
    expect(ADMIN_SECTIONS.find((s) => s.href === "/admin/emails")).toMatchObject({
      group: "system",
      permission: "sistema.emails",
    });
  });
});
