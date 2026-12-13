// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/hooks/use-admin-save", () => ({
  useAdminSave: () => ({
    saving: false,
    toast: null,
    dismiss: vi.fn(),
    run: async (mutation: () => Promise<unknown>) => {
      await mutation();
      return true;
    },
  }),
}));
vi.mock("@/components/admin/admin-toast", () => ({ AdminToast: () => null }));

import { SITE_LIMITS_COPY, SiteLimitsCard, siteLimitError } from "./site-limits-card";
import { definicoesFieldErrors } from "@/lib/definicoes-fields";

afterEach(cleanup);

const STORED = {
  associationBarDaysBefore: 7,
  scheduleNoticeDaysAhead: 14,
  homeNewsCount: 3,
  homeEventsCount: 4,
  homeFeaturedMax: 3,
  footerSponsorsMax: 8,
};

function renderHomeCard() {
  return render(
    <SiteLimitsCard
      title={SITE_LIMITS_COPY.homeTitle}
      fields={[
        { key: "homeEventsCount", label: SITE_LIMITS_COPY.homeEventsCount, help: SITE_LIMITS_COPY.homeEventsCountHelp },
      ]}
    />,
  );
}

describe("SiteLimitsCard", () => {
  beforeEach(() => {
    adminFetch.mockReset();
    adminFetch.mockImplementation(async (_path: string, init?: RequestInit) =>
      init?.method === "PUT" ? { ...STORED, ...JSON.parse(String(init.body)) } : STORED,
    );
  });

  it("shows the stored value with label and help text", async () => {
    renderHomeCard();
    const input = (await screen.findByLabelText(/Número de próximos eventos/)) as HTMLInputElement;
    expect(input.value).toBe("4");
    expect(input.getAttribute("aria-describedby")).toContain("site-limit-homeEventsCount-hint");
    expect(screen.getByText(SITE_LIMITS_COPY.homeEventsCountHelp)).toBeTruthy();
  });

  it("shows an inline pt-PT error and does not save out-of-range values", async () => {
    renderHomeCard();
    const input = await screen.findByLabelText(/Número de próximos eventos/);
    fireEvent.change(input, { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: SITE_LIMITS_COPY.save }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Indica um número inteiro entre 1 e 12.",
    );
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(adminFetch).not.toHaveBeenCalledWith("/api/admin/site-limits", expect.objectContaining({ method: "PUT" }));
  });

  it("saves only its own fields through PUT /api/admin/site-limits", async () => {
    renderHomeCard();
    const input = await screen.findByLabelText(/Número de próximos eventos/);
    fireEvent.change(input, { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: SITE_LIMITS_COPY.save }));
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/site-limits", {
        method: "PUT",
        body: JSON.stringify({ homeEventsCount: 6 }),
      }),
    );
  });
});

describe("siteLimitError", () => {
  it("mirrors the database ranges", () => {
    expect(siteLimitError("associationBarDaysBefore", "0")).toBeNull();
    expect(siteLimitError("scheduleNoticeDaysAhead", "0")).toBe("Indica um número inteiro entre 1 e 60.");
    expect(siteLimitError("footerSponsorsMax", "24")).toBeNull();
    expect(siteLimitError("footerSponsorsMax", "2.5")).not.toBeNull();
    expect(siteLimitError("homeNewsCount", "")).not.toBeNull();
  });
});

describe("definicoesFieldErrors", () => {
  function form(values: Record<string, string>) {
    const data = new FormData();
    for (const [k, v] of Object.entries(values)) data.set(k, v);
    return data;
  }

  it("accepts valid values and an empty email / short name / coordinates / titles", () => {
    expect(
      definicoesFieldErrors(
        form({ clubName: "VH", associationBarDaysBefore: "7", enrollmentNotifyEmail: "", appShortName: "" }),
      ),
    ).toEqual({
      clubName: null,
      appShortName: null,
      enrollmentNotifyEmail: null,
      associationLatitude: null,
      associationLongitude: null,
      associationBarDaysBefore: null,
      fightersWorldTitlesCount: null,
    });
    expect(
      definicoesFieldErrors(
        form({
          clubName: "VH",
          associationBarDaysBefore: "7",
          associationLatitude: "40,9927",
          associationLongitude: "-8.4879",
          fightersWorldTitlesCount: "12",
        }),
      ),
    ).toMatchObject({ associationLatitude: null, associationLongitude: null, fightersWorldTitlesCount: null });
  });

  it("flags a missing club name, coordinates out of range and a bad titles count, in page order", () => {
    const errors = definicoesFieldErrors(
      form({
        clubName: "  ",
        associationBarDaysBefore: "7",
        associationLatitude: "91",
        associationLongitude: "abc",
        fightersWorldTitlesCount: "1,5",
      }),
    );
    expect(errors.clubName).toBe("Indica o nome do clube.");
    expect(errors.associationLatitude).toMatch(/entre −90 e 90/);
    expect(errors.associationLongitude).toMatch(/entre −180 e 180/);
    expect(errors.fightersWorldTitlesCount).toBe("Indica um número inteiro entre 0 e 999, ou deixa em branco.");
    expect(Object.keys(errors).find((key) => errors[key])).toBe("clubName");
  });

  it("flags a bad email, a long short name and days outside 0..60", () => {
    const errors = definicoesFieldErrors(
      form({ associationBarDaysBefore: "61", enrollmentNotifyEmail: "nao-e-email", appShortName: "1234567890123" }),
    );
    expect(errors.associationBarDaysBefore).toBe("Indica um número inteiro entre 0 e 60.");
    expect(errors.enrollmentNotifyEmail).toBe(SITE_LIMITS_COPY.enrollmentEmailInvalid);
    expect(errors.appShortName).toBe(SITE_LIMITS_COPY.appShortNameTooLong);
  });

  it("keeps the required missing-recipient warning text", () => {
    expect(SITE_LIMITS_COPY.enrollmentEmailMissing).toBe("Nenhum email recebe os pedidos de inscrição.");
  });
});
