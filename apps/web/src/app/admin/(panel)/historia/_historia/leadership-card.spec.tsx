/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const saveAndTranslate = vi.hoisted(() => vi.fn());

vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/lib/save-and-translate", () => ({ saveAndTranslate }));
vi.mock("@/components/admin/entity-translations-panel", () => ({
  UNSAVED_PT_REASON: "guarda primeiro",
  EntityTranslationsPanel: (props: { entityType: string; entityId: string | null; fields: { field: string }[] }) => (
    <div data-testid="translations" data-entity={props.entityType} data-id={props.entityId ?? ""}>
      {props.fields.map((f) => f.field).join(",")}
    </div>
  ),
}));
vi.mock("@/components/krajee-file-input", () => ({
  KrajeeFileInput: (props: { value: string | null; folder: string; onChange: (key: string | null) => void }) => (
    <div data-testid="photo" data-folder={props.folder} data-value={props.value ?? ""}>
      <button type="button" onClick={() => props.onChange(null)}>
        Remover foto
      </button>
      <button type="button" onClick={() => props.onChange("people/nova.webp")}>
        Escolher foto
      </button>
    </div>
  ),
}));

import {
  LeadershipCard,
  NO_FOUNDER_WARNING,
  leadershipPayload,
  leadershipFormFrom,
  type LeadershipAdmin,
} from "./leadership-card";

const saved: LeadershipAdmin = {
  settingsId: "settings-1",
  leadershipEnabled: false,
  leadershipTitle: null,
  leadershipIntro: null,
  presidentName: "Ana Silva",
  presidentRoleLabel: null,
  presidentQuote: "Juntos.",
  presidentPhotoKey: "people/ana.jpg",
  leadershipShowFounder: true,
  founderBlurb: null,
};

const coach = { id: "coach-1", name: "Vítor Hugo", published: true, publicationConsent: true };

function renderCard(overrides: Partial<Parameters<typeof LeadershipCard>[0]> = {}) {
  const run = vi.fn(async (task: () => Promise<unknown>) => {
    await task();
    return true;
  });
  const onSaved = vi.fn(async () => {});
  render(
    <LeadershipCard
      data={saved}
      founder={coach}
      saving={false}
      canTranslate={false}
      deeplConfigured={false}
      run={run as never}
      showSuccess={vi.fn()}
      showError={vi.fn()}
      onSaved={onSaved}
      {...overrides}
    />,
  );
  return { run, onSaved };
}

function lastPutBody() {
  const call = adminFetch.mock.calls.at(-1);
  expect(call?.[0]).toBe("/api/admin/history");
  expect(call?.[1]?.method).toBe("PUT");
  return JSON.parse(call?.[1]?.body as string) as Record<string, unknown>;
}

describe("LeadershipCard (/admin/historia)", () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    adminFetch.mockReset();
    adminFetch.mockResolvedValue({ leadership: saved });
    saveAndTranslate.mockReset();
  });

  it("shows the saved values and keeps «Guardar» off until something changes", () => {
    renderCard();
    expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Ana Silva");
    expect(screen.getByLabelText("Cargo").getAttribute("placeholder")).toBe("Presidente da VH Team Fighters");
    expect(screen.getByText("7 de 280 caracteres")).toBeTruthy();
    expect(screen.getByTestId("photo").getAttribute("data-folder")).toBe("people");
    expect((screen.getByRole("button", { name: /Guardar/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("translations").getAttribute("data-entity")).toBe("site_settings");
    expect(screen.getByTestId("translations").textContent).toBe(
      "leadershipTitle,leadershipIntro,presidentRoleLabel,presidentQuote,founderBlurb",
    );
  });

  it("saves the toggles and texts, blanks as null", async () => {
    const user = userEvent.setup();
    const { run, onSaved } = renderCard();
    await user.click(screen.getByRole("switch", { name: "Mostrar no site" }));
    await user.click(screen.getByRole("switch", { name: "Mostrar fundador" }));
    await user.clear(screen.getByLabelText("Citação (opcional)"));
    await user.type(screen.getByLabelText("Texto curto (opcional)"), "Fundou o clube em Lobão.");
    await user.click(screen.getByRole("button", { name: /Guardar/ }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(run).toHaveBeenCalledWith(expect.any(Function), { tags: ["history"] });
    expect(lastPutBody()).toEqual({
      leadershipEnabled: true,
      leadershipTitle: null,
      leadershipIntro: null,
      presidentName: "Ana Silva",
      presidentRoleLabel: null,
      presidentQuote: null,
      presidentPhotoKey: "people/ana.jpg",
      leadershipShowFounder: false,
      founderBlurb: "Fundou o clube em Lobão.",
    });
  });

  it("removes the president photo", async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(screen.getByRole("button", { name: "Remover foto" }));
    expect(screen.getByTestId("photo").getAttribute("data-value")).toBe("");
    await user.click(screen.getByRole("button", { name: /Guardar/ }));
    await waitFor(() => expect(adminFetch).toHaveBeenCalled());
    expect(lastPutBody().presidentPhotoKey).toBeNull();
  });

  it("warns when no coach is linked as founder", () => {
    renderCard({ founder: null });
    expect(screen.getByTestId("hist-leadership-no-founder").textContent).toBe(NO_FOUNDER_WARNING);
  });

  it("warns when the linked coach is not public", () => {
    renderCard({ founder: { ...coach, published: false } });
    expect(screen.getByTestId("hist-leadership-founder-hidden")).toBeTruthy();
    expect(screen.queryByTestId("hist-leadership-no-founder")).toBeNull();
  });

  it("«Guardar e traduzir» translates the site settings entity", async () => {
    const user = userEvent.setup();
    saveAndTranslate.mockImplementation(async (opts: { entityType: string; save: () => Promise<string> }) => {
      const id = await opts.save();
      return { message: `ok ${opts.entityType} ${id}` };
    });
    const showSuccess = vi.fn();
    renderCard({ canTranslate: true, deeplConfigured: true, showSuccess });
    await user.type(screen.getByLabelText("Cargo"), "Presidente");
    await user.click(screen.getByRole("button", { name: "Guardar e traduzir" }));
    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith("ok site_settings settings-1"));
  });
});

describe("leadership form helpers", () => {
  it("default to hidden section and founder on", () => {
    expect(leadershipFormFrom(null)).toMatchObject({ leadershipEnabled: false, leadershipShowFounder: true });
  });

  it("trim texts and send blanks as null", () => {
    const body = leadershipPayload({ ...leadershipFormFrom(saved), presidentName: "  Rui  ", leadershipTitle: "  " });
    expect(body.presidentName).toBe("Rui");
    expect(body.leadershipTitle).toBeNull();
  });
});
