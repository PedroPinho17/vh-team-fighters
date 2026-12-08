import { describe, expect, it } from "vitest";
import { movedPostPath } from "./slug-redirect";

describe("movedPostPath", () => {
  it("is null when the requested slug is the current one", () => {
    expect(movedPostPath("treino-aberto", "treino-aberto")).toBeNull();
    expect(movedPostPath("cria%C3%A7%C3%A3o", "criação")).toBeNull();
    expect(movedPostPath("x", undefined)).toBeNull();
  });

  it("points an old slug at the current address", () => {
    expect(movedPostPath("treino-aberto", "treino-aberto-sabado")).toBe("/noticias/treino-aberto-sabado");
    expect(movedPostPath("%E0%A4%A", "novo")).toBe("/noticias/novo");
  });
});
