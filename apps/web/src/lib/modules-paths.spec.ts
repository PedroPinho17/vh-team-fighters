import { describe, expect, it } from "vitest";
import { isPathEnabled, PUBLIC_MODULE_DEFAULTS } from "./modules";

describe("isPathEnabled", () => {
  const modules = { ...PUBLIC_MODULE_DEFAULTS, association: true, association_menu: false };

  it("follows the most specific module path, sub-pages included", () => {
    expect(isPathEnabled("/associacao", modules)).toBe(true);
    expect(isPathEnabled("/associacao/ementa", modules)).toBe(false);
    expect(isPathEnabled("/associacao/ementa/bebidas", modules)).toBe(false);
    expect(isPathEnabled("/associacao/ementa/bebidas", { ...modules, association_menu: true })).toBe(true);
    expect(isPathEnabled("/associacaox", modules)).toBe(true);
    expect(isPathEnabled("/contactos", modules)).toBe(true);
  });
});
