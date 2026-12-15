import { readFeatureSource } from "@/test-support/feature-source";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Where «Enviar notificação» lives: guards the wiring of the screens that are not rendered in tests. */
const root = join(__dirname, "..", "..");
const read = (rel: string) => readFeatureSource(join(root, rel));

describe("Enviar notificação wiring", () => {
  it("Pagamentos: labelled «Avisar», modal and history (no standalone WhatsApp link)", () => {
    const src = read("app/admin/(panel)/pagamentos/page.tsx");
    expect(src).toContain('visibleLabel="Avisar"');
    expect(src).toContain("Enviar notificação a ");
    expect(src).not.toContain("Avisar no WhatsApp");
    expect(src).not.toContain("isWhatsAppActionVisible");
    expect(src).toMatch(/<SendNotificationModal[\s\S]*emailAvailable=\{access\.emailReminders\}/);
    expect(src).toContain("<NotificationHistory refreshKey={historyKey} />");
  });

  it("Atletas: list button and athlete drawer with the athlete preselected", () => {
    const grid = read("components/admin/members-grid.tsx");
    expect(grid).toContain('const canNotify = mode === "athlete" && paymentsEnabled;');
    expect(grid).toContain("setNotify({ preselected: [{ id: detail.id, fullName: detail.fullName }] })");
    expect(grid).toContain("preselected={notify.preselected}");
    // The drawer stops trapping focus while a dialog is open.
    expect(grid).toContain("!genOpen && !notify && !permanentDelete && !anonymise}");
    expect(read("app/admin/(panel)/atletas/page.tsx")).toContain(
      "emailRemindersEnabled={access.emailReminders}",
    );
  });

  it("Definições de pagamentos: optional WhatsApp group name", () => {
    const src = read("app/admin/(panel)/definicoes/pagamentos/page.tsx");
    expect(src).toContain("Nome do grupo do WhatsApp");
    expect(src).toContain("whatsappGroupName: groupName.trim()");
  });
});
