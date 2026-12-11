/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.fn();
const confirm = vi.fn();
const confirmDanger = vi.fn();

vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));
vi.mock("@/lib/admin-dialog", () => ({
  confirm: (...args: unknown[]) => confirm(...args),
  confirmDanger: (...args: unknown[]) => confirmDanger(...args),
}));

import { ApiError } from "@/lib/admin-api";
import { NewAthleteModal } from "./new-athlete-modal";

const PRICING = {
  period: "2026-12",
  monthlyCents: 3000,
  firstMonthCents: 3000,
  prorationRatio: null,
  priced: true,
  missingPriceGroup: false,
  registrationFeeCents: 2500,
};

const MODALITIES = [
  { id: "boxe", name: "Boxe" },
  { id: "bjj", name: "Jiu-jitsu" },
];

function renderModal(props: Partial<Parameters<typeof NewAthleteModal>[0]> = {}) {
  const onDone = vi.fn();
  const onClose = vi.fn();
  render(
    <NewAthleteModal
      modalities={MODALITIES}
      paymentsEnabled
      onClose={onClose}
      onDone={onDone}
      {...props}
    />,
  );
  return { onDone, onClose };
}

function routes(post: (body: Record<string, unknown>) => unknown) {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.startsWith("/api/admin/members/pricing")) return PRICING;
    if (path === "/api/admin/members" && init?.method === "POST") {
      return post(JSON.parse(String(init.body)) as Record<string, unknown>);
    }
    if (path.startsWith("/api/admin/members/") && init?.method === "PATCH") return { id: "old" };
    throw new Error(`unexpected ${path}`);
  });
}

beforeEach(() => {
  adminFetch.mockReset();
  confirm.mockReset();
  confirmDanger.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("NewAthleteModal", () => {
  it("explains that payments is off instead of showing the form", () => {
    renderModal({ paymentsEnabled: false });
    expect(screen.getByRole("alert").textContent).toMatch(/módulo de pagamentos está desativado/);
    expect(screen.queryByLabelText(/Nome completo/)).toBeNull();
  });

  it("«Selecionar todas» and «Nenhuma» tick and clear every modality", () => {
    routes(() => ({ id: "n", fullName: "Ana" }));
    renderModal();
    const tick = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
    const all = screen.getByRole("button", { name: "Selecionar todas" });
    const none = screen.getByRole("button", { name: "Nenhuma" });
    expect(all.getAttribute("type")).toBe("button");
    fireEvent.click(all);
    expect([tick("Boxe").checked, tick("Jiu-jitsu").checked]).toEqual([true, true]);
    fireEvent.click(none);
    expect([tick("Boxe").checked, tick("Jiu-jitsu").checked]).toEqual([false, false]);
  });

  it("shows the welcome-email checkbox when there is an email", () => {
    routes(() => ({ id: "n", fullName: "Ana" }));
    renderModal({ prefill: { fullName: "Ana", email: "ana@exemplo.pt" } });
    expect(screen.getByLabelText(/Enviar email de boas-vindas ao atleta/)).toBeTruthy();
  });

  it("prefills from a request and offers the three registration options, default «Cobrar»", () => {
    renderModal({
      title: "Converter em atleta",
      prefill: { fullName: "Rui Costa", email: "rui@exemplo.pt", phone: "912345678", notes: "Quero boxe", enrollmentId: "e1" },
    });
    expect((screen.getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe("Rui Costa");
    expect((screen.getByLabelText(/^Email/) as HTMLInputElement).value).toBe("rui@exemplo.pt");
    expect((screen.getByLabelText(/^Telefone/) as HTMLInputElement).value).toBe("912345678");
    expect((screen.getByLabelText(/Notas internas/) as HTMLTextAreaElement).value).toBe("Quero boxe");
    expect((screen.getByLabelText(/Cobrar taxa de inscrição/) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText(/Anterior à app \(não cobrar\)/)).toBeTruthy();
    expect(screen.getByLabelText(/^Isenta/)).toBeTruthy();
    expect(screen.getByText(/aplicam-se a partir do próximo mês/)).toBeTruthy();
    expect(screen.getByLabelText(/Nome completo/).getAttribute("data-1p-ignore")).not.toBeNull();
    expect(screen.getByLabelText(/Enviar email de boas-vindas ao atleta/)).toBeTruthy();
  });

  it("shows the live first payment and creates the athlete linked to the request", async () => {
    routes(() => ({ id: "new-1", fullName: "Rui Costa" }));
    const { onDone } = renderModal({ prefill: { fullName: "Rui Costa", enrollmentId: "e1" } });
    fireEvent.click(screen.getByLabelText("Boxe"));
    await waitFor(() =>
      expect(
        screen.getByText(
          /Primeiro pagamento: 25,00\s*€ \(inscrição\) \+ 30,00\s*€ \(mensalidade de dezembro\) = 55,00\s*€/,
        ),
      ).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Criar atleta" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ kind: "created", memberId: "new-1", fullName: "Rui Costa" }));
    const post = adminFetch.mock.calls.find((c) => c[1]?.method === "POST");
    expect(JSON.parse(String(post?.[1].body))).toMatchObject({
      modalityIds: ["boxe"],
      enrollmentId: "e1",
      registration: { mode: "CHARGE", amountCents: 2500 },
    });
  });

  it("asks for a modality before saving", async () => {
    routes(() => ({ id: "x" }));
    renderModal({ prefill: { fullName: "Rui Costa" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar atleta" }));
    expect((await screen.findByText("Escolhe pelo menos uma modalidade.")).getAttribute("role")).toBe("alert");
    expect(adminFetch).not.toHaveBeenCalledWith("/api/admin/members", expect.anything());
  });

  it("on a duplicate offers «Reativar este atleta» (only the monthly) and «Criar mesmo assim» (force)", async () => {
    let posts = 0;
    routes((body) => {
      posts += 1;
      if (!body.force) {
        throw new ApiError(409, "Já existe um atleta com este email.", {
          code: "DUPLICATE_MEMBER",
          matches: [{ id: "old", fullName: "Rui Antigo", status: "LEFT", isAthlete: true, isMember: false, matchedBy: ["email"] }],
        });
      }
      return { id: "new-2", fullName: "Rui Costa" };
    });
    const { onDone } = renderModal({ prefill: { fullName: "Rui Costa", email: "rui@exemplo.pt" } });
    fireEvent.click(screen.getByLabelText("Boxe"));
    await screen.findByText(/Primeiro pagamento/);
    fireEvent.click(screen.getByRole("button", { name: "Criar atleta" }));
    expect(await screen.findByRole("dialog", { name: "Já existe um atleta com este email" })).toBeTruthy();
    expect(screen.getByText(/Mesmo email/)).toBeTruthy();

    confirm.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole("button", { name: "Reativar este atleta" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ kind: "reactivated", memberId: "old", fullName: "Rui Antigo" }));
    expect(confirm.mock.calls[0][0]).toMatchObject({ text: "Ao reativar, é cobrada apenas a mensalidade deste mês." });
    const patch = adminFetch.mock.calls.find((c) => c[1]?.method === "PATCH");
    expect(JSON.parse(String(patch?.[1].body))).toEqual({ status: "ACTIVE", modalityIds: ["boxe"] });

    fireEvent.click(screen.getByRole("button", { name: "Criar atleta" }));
    await screen.findByRole("dialog", { name: "Já existe um atleta com este email" });
    fireEvent.click(screen.getByRole("button", { name: "Criar mesmo assim" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ kind: "created", memberId: "new-2", fullName: "Rui Costa" }));
    expect(posts).toBe(3);
  });
});

describe("NewAthleteModal with the «plans» module", () => {
  const PLANS = [
    { id: "plan_m", name: "Mensalidade", kind: "TRAINING", active: true, billingCycle: "MONTHLY", amountCents: 2800 },
    { id: "plan_old", name: "Antigo", kind: "TRAINING", active: false, billingCycle: "MONTHLY", amountCents: 2000 },
  ];

  function planRoutes(post: (body: Record<string, unknown>) => unknown) {
    adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path.startsWith("/api/admin/plans")) return PLANS;
      if (path.startsWith("/api/admin/members/pricing")) {
        return path.includes("planId=plan_m") ? { ...PRICING, monthlyCents: 2800, firstMonthCents: 2800, feeSource: "plan" } : PRICING;
      }
      if (path === "/api/admin/members" && init?.method === "POST") {
        return post(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      throw new Error(`unexpected ${path}`);
    });
  }

  it("with the module off shows no plan field and never loads plans", async () => {
    planRoutes(() => ({ id: "n", fullName: "Ana" }));
    renderModal({ prefill: { fullName: "Ana" } });
    fireEvent.click(screen.getByLabelText("Boxe"));
    await screen.findByText(/Primeiro pagamento/);
    expect(screen.queryByLabelText("Plano (opcional)")).toBeNull();
    expect(adminFetch.mock.calls.some((c) => String(c[0]).startsWith("/api/admin/plans"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Criar atleta" }));
    await waitFor(() => expect(adminFetch.mock.calls.some((c) => c[1]?.method === "POST")).toBe(true));
    const post = adminFetch.mock.calls.find((c) => c[1]?.method === "POST");
    expect(JSON.parse(String(post?.[1].body))).not.toHaveProperty("trainingPlanId");
  });

  it("with the module on lists active monthly plans, reprices the first payment and sends the plan", async () => {
    planRoutes(() => ({ id: "n", fullName: "Ana" }));
    const { onDone } = renderModal({ prefill: { fullName: "Ana" }, plansEnabled: true });
    fireEvent.click(screen.getByLabelText("Boxe"));
    const select = (await screen.findByLabelText("Plano (opcional)")) as HTMLSelectElement;
    await waitFor(() => expect(select.options.length).toBe(2));
    expect(select.options[0].text).toBe("Sem plano (preço das modalidades)");
    expect(select.options[1].text).toMatch(/^Mensalidade · 28,00\s€\/mês$/);
    fireEvent.change(select, { target: { value: "plan_m" } });
    await waitFor(() =>
      expect(
        screen.getByText(/28,00 € \(mensalidade de dezembro, plano «Mensalidade»\) = 53,00 €/),
      ).toBeTruthy(),
    );
    expect(adminFetch.mock.calls.some((c) => String(c[0]).includes("planId=plan_m"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Criar atleta" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const post = adminFetch.mock.calls.find((c) => c[1]?.method === "POST");
    expect(JSON.parse(String(post?.[1].body))).toMatchObject({ trainingPlanId: "plan_m" });
  });

  it("is hidden when payments is off even with the module on", () => {
    renderModal({ paymentsEnabled: false, plansEnabled: true });
    expect(screen.queryByLabelText("Plano (opcional)")).toBeNull();
  });
});
