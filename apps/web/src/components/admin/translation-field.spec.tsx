import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TranslationField, type TranslationFieldProps } from "./translation-field";
import type { TranslationItem } from "@/lib/content-translations";

vi.mock("@/lib/admin-api", () => ({ adminFetch: vi.fn() }));

function item(partial: Partial<TranslationItem> = {}): TranslationItem {
  return {
    entityType: "post",
    entityId: "p1",
    field: "title",
    locale: "en",
    value: "Boxing class",
    source: "deepl",
    status: "deepl",
    sourceHash: "h",
    updatedAt: null,
    updatedBy: null,
    ...partial,
  };
}

function render(props: Partial<TranslationFieldProps> = {}) {
  return renderToStaticMarkup(
    <TranslationField
      label="Título"
      entityType="post"
      entityId="p1"
      field="title"
      ptValue="Aula de boxe"
      items={[item()]}
      deeplConfigured
      onTranslationsChanged={() => {}}
      {...props}
    />,
  );
}

describe("TranslationField", () => {
  it("shows PT | EN | ES | FR tabs with PT selected by default", () => {
    const html = render();
    for (const code of ["PT", "EN", "ES", "FR"]) expect(html).toContain(`>${code}`);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>PT/);
    expect(html).toContain('value="Aula de boxe"');
  });

  it("the PT tab is read-only unless the parent owns the text", () => {
    expect(render()).toContain("readOnly");
    expect(render({ onPtChange: () => {} })).not.toContain("readOnly");
  });

  it("shows the stored value, the Automática badge and the DeepL button on the EN tab", () => {
    const html = render({ initialLocale: "en" });
    expect(html).toContain('value="Boxing class"');
    expect(html).toContain("Automática");
    expect(html).toContain("Gerar com DeepL");
    expect(html).toContain("Guardar tradução");
    // No override yet: nothing to reset.
    expect(html).not.toContain("Repor automática");
  });

  it("shows the Manual badge and «Repor automática» for an override", () => {
    const html = render({
      initialLocale: "en",
      items: [item({ source: "manual", status: "manual" })],
    });
    expect(html).toContain("Manual");
    expect(html).toContain("Repor automática");
  });

  it("flags a stale translation as Desatualizada with an explanation", () => {
    const html = render({
      initialLocale: "en",
      items: [item({ source: "manual", status: "stale" })],
    });
    expect(html).toContain("Desatualizada");
    expect(html).toContain("O texto em português mudou");
    expect(html).toContain("Repor automática");
  });

  it("shows Em falta when nothing is stored yet", () => {
    const html = render({ initialLocale: "fr", items: [item({ locale: "en" })] });
    expect(html).toContain("Em falta");
    expect(html).toContain('value=""');
  });

  it("disables DeepL with a hint when it is not configured", () => {
    const html = render({ initialLocale: "es", deeplConfigured: false, items: [] });
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Gerar com DeepL/);
    expect(html).toContain("DeepL não está configurado");
  });

  it("is disabled until the content has an id (unsaved)", () => {
    const html = render({ initialLocale: "en", entityId: null, items: null });
    expect(html).toContain("Guarda primeiro para poderes traduzir");
    expect(html).toMatch(/<input[^>]*disabled/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Gerar com DeepL/);
  });

  it("uses a textarea for long fields and an input for short ones", () => {
    expect(render({ field: "body", label: "Texto", initialLocale: "en" })).toContain("<textarea");
    expect(render({ field: "title", initialLocale: "en" })).not.toContain("<textarea");
  });

  it("follows the ARIA tabs pattern: roving tabindex and linked tab and panel ids", () => {
    const html = render({ initialLocale: "es" });
    // Only the selected tab is in the tab order.
    expect(html).toMatch(/id="tr-post-title-tab-es"[^>]*aria-selected="true"[^>]*tabindex="0"/);
    for (const code of ["pt", "en", "fr"]) {
      expect(html).toMatch(new RegExp(`id="tr-post-title-tab-${code}"[^>]*aria-selected="false"[^>]*tabindex="-1"`));
    }
    expect(html).toContain('role="tablist"');
    // Every tab controls the panel, and the panel is labelled by the open tab.
    expect(html.match(/aria-controls="tr-post-title-panel"/g)).toHaveLength(4);
    expect(html).toMatch(/id="tr-post-title-panel"[^>]*role="tabpanel"[^>]*aria-labelledby="tr-post-title-tab-es"/);
  });

  it("keeps the same tab and panel ids on every tab", () => {
    const pt = render({ initialLocale: "pt" });
    const fr = render({ initialLocale: "fr" });
    for (const html of [pt, fr]) {
      expect(html).toContain('id="tr-post-title-panel"');
      expect(html).toContain('id="tr-post-title-tab-en"');
    }
  });

  it("marks translated tabs with a status dot", () => {
    const html = render();
    expect(html).toContain("bg-sky-400");
  });

  it("declares aria-invalid on the field input when an error is shown", () => {
    const source = readFileSync(join(__dirname, "translation-field.tsx"), "utf8");
    expect(source).toContain('"aria-invalid": error ? true : undefined');
  });
});
