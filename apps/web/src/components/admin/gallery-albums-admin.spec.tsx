/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const confirmDanger = vi.hoisted(() => vi.fn(async () => true));

vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/lib/revalidate-site", () => ({ revalidateSite: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-dialog", () => ({ confirm: vi.fn(async () => true), confirmDanger }));
vi.mock("@/components/admin/admin-toast", () => ({
  AdminToast: () => null,
  useAdminToast: () => ({ showSuccess: vi.fn(), showError: vi.fn(), dismiss: vi.fn(), toast: null }),
}));
// The real panel loads every locale; a stub that runs «Traduzir tudo» is enough here.
vi.mock("@/components/admin/entity-translations-panel", async () => {
  const { generateTranslations } = await import("@/lib/content-translations");
  return {
    UNSAVED_PT_REASON: "Guarda primeiro.",
    EntityTranslationsPanel: (props: { entityType: string; entityId: string; fields: Array<{ ptValue: string }> }) => (
      <section id="traducoes" aria-label="Traduções">
        <p>{`${props.entityType}:${props.entityId}:${props.fields[0]?.ptValue}`}</p>
        <button
          type="button"
          onClick={() =>
            void generateTranslations({
              entityType: props.entityType as "gallery_album",
              entityId: props.entityId,
              overwriteManual: false,
            })
          }
        >
          Traduzir tudo
        </button>
      </section>
    ),
  };
});

import {
  ALBUM_DELETE_CONFIRM,
  GalleryAlbumPicker,
  GalleryAlbumsAdmin,
  photoAlbumPayload,
  type AdminGalleryAlbum,
} from "./gallery-albums-admin";

const ALBUMS: AdminGalleryAlbum[] = [
  { id: "al2", name: "Torneios", slug: "torneios", sortOrder: 2, photoCount: 1 },
  { id: "al1", name: "Treinos", slug: "treinos", sortOrder: 1, photoCount: 3 },
];

const status = (s: "missing" | "complete") => ({
  en: s,
  es: s,
  fr: s,
  missingCount: s === "missing" ? 1 : 0,
  staleCount: 0,
});

describe("GalleryAlbumsAdmin", () => {
  let translated: boolean;
  const onChanged = vi.fn();

  beforeEach(() => {
    translated = false;
    onChanged.mockReset();
    confirmDanger.mockClear();
    adminFetch.mockReset();
    adminFetch.mockImplementation(async (url: string, init?: { method?: string }) => {
      if (url.startsWith("/api/admin/translations/summary")) {
        return {
          entityType: "gallery_album",
          items: { al1: status(translated ? "complete" : "missing"), al2: status("missing") },
        };
      }
      if (url.startsWith("/api/admin/translations/generate")) {
        translated = true;
        return { generated: 3, skipped: 0, items: [], tags: [] };
      }
      if (url.endsWith("/photos")) {
        return [
          { id: "p1", imageKey: "gallery/p1.jpg", alt: "Pódio", published: true },
          { id: "p2", imageKey: "gallery/p2.jpg", videoKey: "gallery/p2.mp4", alt: null, published: false },
        ];
      }
      if (url === "/api/admin/gallery-albums" && init?.method === "POST") {
        return { id: "al9", name: "Gala", slug: "gala", sortOrder: 3, photoCount: 0 };
      }
      return { ok: true };
    });
  });

  afterEach(cleanup);

  function renderAdmin(albums = ALBUMS, canTranslate = true) {
    return render(
      <GalleryAlbumsAdmin
        albums={albums}
        loading={false}
        onChanged={onChanged}
        canTranslate={canTranslate}
        deeplConfigured={false}
        onRequestShow={vi.fn()}
      />,
    );
  }

  it("shows the empty state when there are no albums", () => {
    renderAdmin([]);
    expect(screen.getByText("Ainda sem álbuns")).toBeTruthy();
  });

  it("lists albums in order with their photo count", () => {
    renderAdmin();
    const items = within(screen.getByRole("list", { name: "Álbuns" })).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Treinos3 fotos"),
      expect.stringContaining("Torneios1 foto"),
    ]);
  });

  it("shows each album's cover in the list, or «Sem capa» when it has no published photo", () => {
    renderAdmin([
      { ...ALBUMS[1], coverKey: "gallery/p1.jpg" },
      { ...ALBUMS[0], coverKey: null },
    ]);
    const [treinos, torneios] = within(screen.getByRole("list", { name: "Álbuns" })).getAllByRole("listitem");
    const img = within(treinos).getByTestId("album-list-cover");
    expect(img.tagName).toBe("IMG");
    expect(decodeURIComponent(img.getAttribute("src") ?? "")).toContain("gallery/p1.jpg");
    expect(within(torneios).getByTestId("album-list-cover").textContent).toBe("Sem capa");
  });

  it("creates an album, with inline errors for an empty or duplicate name", async () => {
    renderAdmin();
    fireEvent.click(screen.getAllByRole("button", { name: "Novo álbum" })[0]);
    const nameInput = screen.getByLabelText(/Nome do álbum/);
    expect((screen.getByLabelText("Ordem") as HTMLInputElement).value).toBe("3");

    fireEvent.change(nameInput, { target: { value: " " } });
    fireEvent.submit(nameInput.closest("form")!);
    expect(await screen.findByText("Escreve o nome do álbum.")).toBeTruthy();

    fireEvent.change(nameInput, { target: { value: "TREINOS" } });
    fireEvent.submit(nameInput.closest("form")!);
    expect(await screen.findByText("Já existe um álbum com este nome.")).toBeTruthy();
    expect(adminFetch).not.toHaveBeenCalledWith("/api/admin/gallery-albums", expect.anything());

    fireEvent.change(nameInput, { target: { value: "  Gala  " } });
    fireEvent.submit(nameInput.closest("form")!);
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/gallery-albums", {
        method: "POST",
        body: JSON.stringify({ name: "Gala", sortOrder: 3, category: null }),
      }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("translating an album turns its list badges green without reloading", async () => {
    renderAdmin();
    const row = () => screen.getAllByRole("listitem").find((li) => li.textContent?.includes("Treinos"))!;
    await waitFor(() => expect(row().querySelectorAll("[class*='bg-panel-2']").length).toBe(3));
    expect(row().querySelectorAll("[class*='emerald']").length).toBe(0);

    fireEvent.click(within(row()).getByRole("button", { name: "Editar" }));
    expect(screen.getByText("gallery_album:al1:Treinos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Traduzir tudo" }));

    await waitFor(() => expect(row().querySelectorAll("[class*='emerald']").length).toBe(3));
  });

  it("renaming sends PUT with the new name", async () => {
    renderAdmin();
    const row = screen.getAllByRole("listitem").find((li) => li.textContent?.includes("Torneios"))!;
    fireEvent.click(within(row).getByRole("button", { name: "Editar" }));
    const nameInput = screen.getByLabelText(/Nome do álbum/);
    fireEvent.change(nameInput, { target: { value: "Torneios 2026" } });
    fireEvent.submit(nameInput.closest("form")!);
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/gallery-albums/al2", {
        method: "PUT",
        body: JSON.stringify({ name: "Torneios 2026", sortOrder: 2, category: null, coverItemId: null }),
      }),
    );
  });

  it("chooses a category from the fixed list and saves it", async () => {
    renderAdmin([{ ...ALBUMS[1], category: "COMPETITION" }]);
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const group = screen.getByRole("group", { name: "Categoria" });
    expect((within(group).getByLabelText("Competição") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("button", { name: "Guardar alterações" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(within(group).getByLabelText("Graduação"));
    fireEvent.submit(screen.getByLabelText(/Nome do álbum/).closest("form")!);
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/gallery-albums/al1", {
        method: "PUT",
        body: JSON.stringify({ name: "Treinos", sortOrder: 1, category: "GRADUATION", coverItemId: null }),
      }),
    );
  });

  it("chooses the album cover among its photos and saves it", async () => {
    renderAdmin([{ ...ALBUMS[1], coverItemId: null }]);
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const cover = await screen.findByRole("group", { name: "Capa" });
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/gallery-albums/al1/photos");
    expect(within(cover).getByRole("button", { name: /Automática/ }).getAttribute("aria-pressed")).toBe("true");
    expect(within(cover).getByRole("button", { name: "Foto 2 (vídeo, não publicada)" })).toBeTruthy();

    fireEvent.click(within(cover).getByRole("button", { name: "Foto 1: Pódio" }));
    expect(within(cover).getByRole("button", { name: "Foto 1: Pódio" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.submit(screen.getByLabelText(/Nome do álbum/).closest("form")!);
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/gallery-albums/al1", {
        method: "PUT",
        body: JSON.stringify({ name: "Treinos", sortOrder: 1, category: null, coverItemId: "p1" }),
      }),
    );
  });

  it("a cover that left the album shows as automatic and does not count as a change", async () => {
    renderAdmin([{ ...ALBUMS[1], coverItemId: "moved" }]);
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const cover = await screen.findByRole("group", { name: "Capa" });
    expect(within(cover).getByRole("button", { name: /Automática/ }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByRole("button", { name: "Guardar alterações" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("explains when the album photos cannot be loaded", async () => {
    const base = adminFetch.getMockImplementation()!;
    adminFetch.mockImplementation(async (url: string, init?: { method?: string }) => {
      if (url.endsWith("/photos")) throw new Error("offline");
      return base(url, init);
    });
    renderAdmin();
    fireEvent.click(within(screen.getAllByRole("listitem")[0]).getByRole("button", { name: "Editar" }));
    expect(await screen.findByText(/Não foi possível carregar as fotos do álbum/)).toBeTruthy();
  });

  it("deletes an album after confirming that photos stay without album", async () => {
    renderAdmin();
    const row = screen.getAllByRole("listitem").find((li) => li.textContent?.includes("Torneios"))!;
    fireEvent.click(within(row).getByRole("button", { name: "Apagar" }));
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/gallery-albums/al2", { method: "DELETE" }),
    );
    expect(confirmDanger).toHaveBeenCalledWith({ text: ALBUM_DELETE_CONFIRM });
    expect(ALBUM_DELETE_CONFIRM).toBe("Apagar o álbum? As fotos ficam sem álbum.");
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
});

describe("photo album selector", () => {
  afterEach(cleanup);

  it("payload: chosen id, none, existing name (any case) or a new name", () => {
    expect(photoAlbumPayload(ALBUMS, "al1", "")).toEqual({ albumId: "al1" });
    expect(photoAlbumPayload(ALBUMS, null, "  ")).toEqual({ albumId: null });
    expect(photoAlbumPayload(ALBUMS, null, " treinos ")).toEqual({ albumId: "al1" });
    expect(photoAlbumPayload(ALBUMS, "al1", "Gala  2026")).toEqual({ albumName: "Gala 2026" });
  });

  function Harness({ initial = null as string | null }) {
    const [albumId, setAlbumId] = useState<string | null>(initial);
    const [name, setName] = useState("");
    return (
      <GalleryAlbumPicker
        albums={ALBUMS}
        albumId={albumId}
        newAlbumName={name}
        onSelect={(id) => {
          setAlbumId(id);
          setName("");
        }}
        onNewAlbumNameChange={setName}
      />
    );
  }

  it("lets the user pick an album, no album, or type a new one", () => {
    render(<Harness initial="al2" />);
    const pressed = () =>
      screen
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.textContent);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Sem álbum",
      "Treinos",
      "Torneios",
    ]);
    expect(pressed()).toEqual(["Torneios"]);

    fireEvent.click(screen.getByRole("button", { name: "Sem álbum" }));
    expect(pressed()).toEqual(["Sem álbum"]);

    const input = screen.getByLabelText("Criar álbum novo");
    fireEvent.change(input, { target: { value: "treinos" } });
    expect(pressed()).toEqual(["Treinos"]);
    expect(screen.getByText("Já existe: a foto fica no álbum «Treinos».")).toBeTruthy();

    fireEvent.change(input, { target: { value: "Gala" } });
    expect(pressed()).toEqual([]);
    expect(screen.getByText("O álbum «Gala» é criado ao guardar.")).toBeTruthy();
  });
});
