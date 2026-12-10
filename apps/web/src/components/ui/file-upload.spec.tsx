/** @vitest-environment jsdom */

import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileUpload, ASPECT_PORTRAIT, cropImageToWebpFile } from "./file-upload";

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

vi.mock("react-easy-crop", () => ({
  default: function MockCropper({
    onCropComplete,
  }: {
    onCropComplete: (c: unknown, area: { x: number; y: number; width: number; height: number }) => void;
  }) {
    return (
      <button
        type="button"
        data-testid="mock-crop"
        onClick={() => onCropComplete({}, { x: 0, y: 0, width: 10, height: 10 })}
      >
        Crop ready
      </button>
    );
  },
}));

type Item = { id: string; name: string; imageUrl: string | null };
const KICK: Item = { id: "kick", name: "Kickboxing", imageUrl: "modalities/kick-old.png" };
const MUAY: Item = { id: "muay", name: "Muay tay", imageUrl: null };
const BOXE: Item = { id: "boxe", name: "Boxe", imageUrl: "modalities/boxe.webp" };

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
      <FileUpload
        key={keyed ? (editing?.id ?? "new") : undefined}
        label="Imagem"
        folder="modalities"
        value={imageUrl}
        onChange={setImageUrl}
        aspect={null}
      />
      <output data-testid="saved">{imageUrl ?? "none"}</output>
    </div>
  );
}

function previewSrc(): string | null {
  return document.querySelector("img")?.getAttribute("src") ?? null;
}

async function upload(name: string, type = "image/png") {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const file = new File(["x"], name, { type });
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
  const useOriginal = await screen.findByRole("button", { name: "Usar original (sem cortar)" });
  await act(async () => {
    fireEvent.click(useOriginal);
  });
  await waitFor(() => expect(screen.getByTestId("saved").textContent).toBe(`modalities/${name}`));
}

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:local-${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => cleanup());

describe("FileUpload client validation", () => {
  it("rejects unsupported types with a pt-PT message", async () => {
    render(<FileUpload label="Imagem" value={null} onChange={() => undefined} aspect={null} />);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(["x"], "doc.pdf", { type: "application/pdf" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    expect((await screen.findByRole("alert")).textContent).toMatch(/Formato não suportado/);
  });

  it("rejects files over 10 MB", async () => {
    render(<FileUpload label="Imagem" value={null} onChange={() => undefined} aspect={null} />);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [big] } });
    });
    expect((await screen.findByRole("alert")).textContent).toMatch(/10 MB/);
  });
});

describe("FileUpload remove / replace", () => {
  it("remove clears the value", async () => {
    const onChange = vi.fn();
    render(
      <FileUpload
        label="Imagem"
        value="modalities/boxe.webp"
        onChange={onChange}
        aspect={null}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Remover imagem" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("Trocar opens another file pick and uploads", async () => {
    const onChange = vi.fn();
    render(
      <FileUpload
        label="Imagem"
        folder="modalities"
        value="modalities/boxe.webp"
        onChange={onChange}
        aspect={null}
      />,
    );
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(["x"], "nova.png", { type: "image/png" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Usar original (sem cortar)" }));
    });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("modalities/nova.png"));
  });
});

describe.each([
  ["without a key (component resets itself)", false],
  ["keyed by the entity id (as the admin pages do)", true],
])("FileUpload image state %s", (_label, keyed) => {
  it("switching items after an upload shows each item's own image, or none", async () => {
    render(<Harness keyed={keyed} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Kickboxing" }));
    expect(previewSrc()).toBe("https://cdn.example/modalities/kick-old.png");

    await upload("kickboxing.png");
    expect(previewSrc()).toMatch(/^blob:local-/);
    expect(screen.getByText("kickboxing.png")).toBeTruthy();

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

describe("FileUpload crop", () => {
  it("cropImageToWebpFile is exported for canvas export", () => {
    expect(typeof cropImageToWebpFile).toBe("function");
  });

  it("opens the crop modal when a file is picked", async () => {
    render(
      <FileUpload label="Foto" value={null} onChange={() => undefined} aspect={1} preview="square" />,
    );
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(["x"], "face.png", { type: "image/png" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    expect(await screen.findByRole("dialog", { name: "Recortar imagem" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Usar original (sem cortar)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Original" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "1:1" })).toBeTruthy();
  });

  it("opens crop modal even when aspect is null (posters keep original by default)", async () => {
    expect(ASPECT_PORTRAIT).toBeCloseTo(4 / 5);
    render(
      <FileUpload label="Cartaz" value={null} onChange={() => undefined} preview="wide" aspect={null} />,
    );
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(["x"], "poster.png", { type: "image/png" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    expect(await screen.findByRole("dialog", { name: "Recortar imagem" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Original" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("dropzone is clickable with a single choose control", () => {
    render(<FileUpload label="Imagem" value={null} onChange={() => undefined} aspect={null} />);
    expect(screen.getByRole("button", { name: "Escolher ficheiro" })).toBeTruthy();
    expect(document.querySelector(".cursor-pointer")).toBeTruthy();
  });
});
