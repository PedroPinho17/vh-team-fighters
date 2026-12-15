/** @vitest-environment jsdom */

import { join } from "node:path";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFeatureSource } from "@/test-support/feature-source";
import { KrajeeFileInput } from "./krajee-file-input";

vi.mock("@/lib/admin-api", () => ({
  uploadImage: vi.fn(async (file: File) => ({ key: `modalities/${file.name}` })),
}));

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return {
    ...actual,
    mediaUrl: (key?: string | null) => (key ? `https://cdn.example/${key}` : null),
  };
});

type Item = { id: string; name: string; imageUrl: string | null };
const KICK: Item = { id: "kick", name: "Kickboxing", imageUrl: "modalities/kick-old.png" };
const MUAY: Item = { id: "muay", name: "Muay tay", imageUrl: null };
const BOXE: Item = { id: "boxe", name: "Boxe", imageUrl: "modalities/boxe.webp" };

/** Same shape as the admin list pages: one form, editing one item at a time. */
function Harness({ keyed }: { keyed: boolean }) {
  const [editing, setEditing] = useState<Item | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const start = (item: Item) => {
    setEditing(item);
    setImageUrl(item.imageUrl);
  };
  const reset = () => {
    setEditing(null);
    setImageUrl(null);
  };
  return (
    <div>
      {[KICK, MUAY, BOXE].map((item) => (
        <button key={item.id} type="button" onClick={() => start(item)}>
          Editar {item.name}
        </button>
      ))}
      <button type="button" onClick={reset}>
        Nova modalidade
      </button>
      <button type="button" onClick={() => editing && start(editing)}>
        Cancelar
      </button>
      <KrajeeFileInput
        key={keyed ? (editing?.id ?? "new") : undefined}
        label="Imagem"
        folder="modalities"
        value={imageUrl}
        onChange={setImageUrl}
      />
      <output data-testid="saved">{imageUrl ?? "none"}</output>
    </div>
  );
}

function previewSrc(): string | null {
  return document.querySelector("img")?.getAttribute("src") ?? null;
}

async function upload(name: string) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const file = new File(["x"], name, { type: "image/png" });
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
  await act(async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Usar original (sem cortar)" }));
  });
  await waitFor(() => expect(screen.getByTestId("saved").textContent).toBe(`modalities/${name}`));
}

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:local-${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => cleanup());

describe.each([
  ["without a key (component resets itself)", false],
  ["keyed by the entity id (as the admin pages do)", true],
])("KrajeeFileInput image state %s", (_label, keyed) => {
  it("switching items after an upload shows each item's own image, or none", async () => {
    render(<Harness keyed={keyed} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Kickboxing" }));
    expect(previewSrc()).toBe("https://cdn.example/modalities/kick-old.png");

    await upload("kickboxing.png");
    expect(previewSrc()).toMatch(/^blob:local-/);
    expect(screen.getByText("kickboxing.png")).toBeTruthy();

    // The bug: «Muay tay» (no image) still showed kickboxing.png.
    fireEvent.click(screen.getByRole("button", { name: "Editar Muay tay" }));
    await waitFor(() => expect(previewSrc()).toBeNull());
    expect(screen.queryByText("kickboxing.png")).toBeNull();
    expect(screen.getByRole("button", { name: "Escolher ficheiro" })).toBeTruthy();
    expect(screen.getByTestId("saved").textContent).toBe("none");

    fireEvent.click(screen.getByRole("button", { name: "Editar Boxe" }));
    await waitFor(() => expect(previewSrc()).toBe("https://cdn.example/modalities/boxe.webp"));
  });

  it("«Nova» starts empty after an upload", async () => {
    render(<Harness keyed={keyed} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Boxe" }));
    await upload("novo.png");
    fireEvent.click(screen.getByRole("button", { name: "Nova modalidade" }));
    await waitFor(() => expect(previewSrc()).toBeNull());
    expect(screen.queryByText("novo.png")).toBeNull();
    expect(screen.getByTestId("saved").textContent).toBe("none");
  });

  it("«Cancelar» restores the item's saved image", async () => {
    render(<Harness keyed={keyed} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Kickboxing" }));
    await upload("outra.png");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(previewSrc()).toBe("https://cdn.example/modalities/kick-old.png"));
    expect(screen.queryByText("outra.png")).toBeNull();
    expect(screen.getByTestId("saved").textContent).toBe("modalities/kick-old.png");
  });
});

describe("admin forms with an image upload", () => {
  it.each(["modalidades", "events", "gallery", "historia", "patrocinadores", "people", "posts", "associacao"])(
    "%s keys the upload field by the edited item",
    (page) => {
      const src = readFeatureSource(join(process.cwd(), `src/app/admin/(panel)/${page}/page.tsx`));
      expect(src).toMatch(/<KrajeeFileInput\s+key=\{editingId \?\? "new"\}/);
    },
  );
});
