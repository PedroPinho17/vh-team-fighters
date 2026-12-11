import { describe, expect, it } from "vitest";
import { buildDeleteConfirm, galleryItemLabel, scheduleSlotLabel } from "./admin-delete";

describe("buildDeleteConfirm", () => {
  it("names the item and says it is permanent", () => {
    expect(buildDeleteConfirm("Torneio de Verão")).toBe(
      "Apagar «Torneio de Verão»? Esta ação é permanente.",
    );
  });

  it("falls back to a generic noun when the label is empty", () => {
    expect(buildDeleteConfirm("  ")).toBe("Apagar este registo? Esta ação é permanente.");
    expect(buildDeleteConfirm(null, "esta imagem")).toBe(
      "Apagar esta imagem? Esta ação é permanente.",
    );
  });

  it("collapses whitespace and truncates very long labels", () => {
    expect(buildDeleteConfirm("A   B\nC")).toContain("«A B C»");
    const msg = buildDeleteConfirm("x".repeat(200));
    expect(msg).toContain("…»");
    expect(msg.length).toBeLessThan(120);
  });
});

describe("galleryItemLabel", () => {
  it("prefers alt, then file name (with album), then album", () => {
    expect(galleryItemLabel({ alt: "Treino", imageKey: "gallery/a.jpg" })).toBe("Treino");
    expect(galleryItemLabel({ imageKey: "gallery/a.jpg", album: { name: "2025" } })).toBe(
      "a.jpg (2025)",
    );
    expect(galleryItemLabel({ imageKey: "gallery/a.jpg", album: null })).toBe("a.jpg");
    expect(galleryItemLabel({ imageKey: "gallery/a.jpg" })).toBe("a.jpg");
    expect(galleryItemLabel({ album: { name: "2025" } })).toBe("2025");
  });
});

describe("scheduleSlotLabel", () => {
  it("combines modality, day label and times", () => {
    expect(
      scheduleSlotLabel(
        { day: "MONDAY", startTime: "19:00", endTime: "20:30", modality: "Jiu-Jitsu" },
        { MONDAY: "Segunda" },
      ),
    ).toBe("Jiu-Jitsu · Segunda 19:00-20:30");
  });

  it("falls back to the raw day key", () => {
    expect(
      scheduleSlotLabel({ day: "MONDAY", startTime: "19:00", endTime: "20:30", modality: "MMA" }),
    ).toBe("MMA · MONDAY 19:00-20:30");
  });
});
