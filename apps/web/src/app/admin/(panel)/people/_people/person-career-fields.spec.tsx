// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-api", () => ({ adminFetch: vi.fn() }));
vi.mock("@/components/admin/person-credentials-editor", () => ({
  PersonCredentialsEditor: () => <div data-testid="credentials-editor" />,
}));
vi.mock("@/components/admin/person-cv-editor", () => ({
  PersonCvEditor: () => <div data-testid="cv-editor" />,
}));

import { PersonCareerFields } from "./person-career-fields";
import type { PeopleState } from "./use-people";

function screenState(role: string, editingId: string | null = "p1"): PeopleState {
  return {
    saving: false,
    run: vi.fn(),
    showError: vi.fn(),
    editingId,
    form: { role, yearsExperience: "", rank: "", foundedYear: "", championsSinceYear: "" },
    setForm: vi.fn(),
    cvPdfKey: null,
    setCvPdfKey: vi.fn(),
    milestones: [],
    setMilestones: vi.fn(),
    credentials: [],
    setCredentials: vi.fn(),
    fieldErrors: {},
    setFieldErrors: vi.fn(),
    syncCareerLists: vi.fn(),
  } as unknown as PeopleState;
}

afterEach(cleanup);

describe("PersonCareerFields", () => {
  it("FIGHTER: shows the athlete Percurso editor and no career data, credentials or CV", () => {
    render(<PersonCareerFields screen={screenState("FIGHTER")} />);
    expect(screen.getByRole("heading", { name: /Percurso \/ Linha temporal/ })).toBeTruthy();
    expect(screen.getByTestId("people-percurso-empty")).toBeTruthy();
    expect(screen.queryByText("Dados de carreira")).toBeNull();
    expect(screen.queryByLabelText("Anos de experiência")).toBeNull();
    expect(screen.queryByLabelText("Grau")).toBeNull();
    expect(screen.queryByTestId("credentials-editor")).toBeNull();
    expect(screen.queryByTestId("cv-editor")).toBeNull();
    expect(screen.queryByTestId("people-career-sections")).toBeNull();
  });

  it("FIGHTER not saved yet: asks to save the profile first", () => {
    render(<PersonCareerFields screen={screenState("FIGHTER", null)} />);
    expect(screen.getByText("Guarda o perfil primeiro para adicionar o percurso.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Percurso/ })).toBeNull();
  });

  it("COACH: unchanged — career data, the coach Percurso, credentials and CV", () => {
    render(<PersonCareerFields screen={screenState("COACH")} />);
    expect(screen.getByTestId("people-career-sections")).toBeTruthy();
    expect(screen.getByText("Dados de carreira")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Percurso" })).toBeTruthy();
    expect(screen.queryByTestId("people-percurso-hint")).toBeNull();
    expect(screen.getByTestId("credentials-editor")).toBeTruthy();
    expect(screen.getByTestId("cv-editor")).toBeTruthy();
  });
});
