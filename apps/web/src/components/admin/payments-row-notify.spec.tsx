/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { adminFetch, toastSuccess } = vi.hoisted(() => ({ adminFetch: vi.fn(), toastSuccess: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/pagamentos",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: { user: { role: "ADMIN" } }, isPending: false }) },
}));
vi.mock("@/lib/modules", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/modules")>()),
  getPublicModules: async () => ({
    ...(await importOriginal<typeof import("@/lib/modules")>()).PUBLIC_MODULE_DEFAULTS,
    payments: true,
    membership: false,
    email_reminders: true,
  }),
}));
vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));
vi.mock("@/lib/admin-dialog", () => ({
  confirm: vi.fn(),
  confirmDanger: vi.fn(),
  toastSuccess: (...a: unknown[]) => toastSuccess(...a),
  toastError: vi.fn(),
  dismissAdminToast: vi.fn(),
}));

import Page from "../../app/admin/(panel)/pagamentos/page";
import { RowIconAction } from "./row-icon-action";
import { SendNotificationModal } from "./send-notification-modal";
import {
  channelUnavailableReason,
  firstAvailableChannel,
  lastNotifiedLabel,
  NO_EMAIL_REASON,
  NO_PHONE_REASON,
  rowNotifyDisabledReason,
} from "@/lib/notifications";
import { chargeNotificationContext } from "@/lib/billing-ui";
import type { ChargeRow } from "@/lib/billing";

function charge(over: Partial<ChargeRow> & { member?: Partial<NonNullable<ChargeRow["member"]>> } = {}): ChargeRow {
  const { member, ...rest } = over;
  return {
    id: "c1",
    memberId: "m1",
    planId: null,
    kind: "MONTHLY",
    period: "2026-12",
    suggestedAmountCents: 3500,
    amountCents: 3500,
    amountOverridden: false,
    dueDate: "2026-12-08",
    status: "PENDING",
    paidCents: 1000,
    remainingCents: 2500,
    isOverdue: true,
    lastNotifiedAt: null,
    member: {
      id: "m1",
      fullName: "Ana Silva",
      email: "ana@example.com",
      phone: "912345678",
      hasEmail: true,
      hasPhone: true,
      modalities: [],
      ...member,
    },
    ...rest,
  } as ChargeRow;
}

afterEach(() => cleanup());

const text = (el: Element) => el.textContent ?? "";
const isDisabled = (el: Element) => (el as HTMLButtonElement).disabled;
/** Text of the elements named by aria-describedby (what a screen reader reads after the name). */
function description(el: Element): string {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => el.ownerDocument.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();
}
beforeEach(() => {
  vi.clearAllMocks();
});

describe("row notification helpers", () => {
  it("rowNotifyDisabledReason: only off when no channel can reach the athlete", () => {
    expect(rowNotifyDisabledReason({ hasEmail: true, hasPhone: true }, true)).toBeNull();
    expect(rowNotifyDisabledReason({ hasEmail: false, hasPhone: true }, true)).toBeNull();
    expect(rowNotifyDisabledReason({ hasEmail: true, hasPhone: false }, true)).toBeNull();
    expect(rowNotifyDisabledReason({ hasEmail: false, hasPhone: false }, true)).toMatch(/Sem email nem telemóvel/);
    expect(rowNotifyDisabledReason({ hasEmail: true, hasPhone: false }, false)).toMatch(/emails está desligado/);
    expect(rowNotifyDisabledReason(null, true)).toMatch(/não tem atleta/);
  });

  it("channelUnavailableReason explains a missing email or phone, and the email module rule wins", () => {
    const contacts = { hasEmail: false, hasPhone: true };
    expect(channelUnavailableReason("EMAIL", { emailAvailable: true, contacts })).toBe(NO_EMAIL_REASON);
    expect(channelUnavailableReason("EMAIL_AND_WHATSAPP", { emailAvailable: true, contacts })).toBe(NO_EMAIL_REASON);
    expect(channelUnavailableReason("WHATSAPP", { emailAvailable: true, contacts })).toBeNull();
    expect(channelUnavailableReason("WHATSAPP", { emailAvailable: true, contacts: { hasEmail: true, hasPhone: false } })).toBe(
      NO_PHONE_REASON,
    );
    expect(channelUnavailableReason("EMAIL", { emailAvailable: false, contacts })).toMatch(/módulo/);
    // Without one athlete's contacts (bulk send) only the module rule applies.
    expect(channelUnavailableReason("EMAIL", { emailAvailable: true })).toBeNull();
    expect(firstAvailableChannel({ emailAvailable: true, contacts })).toBe("WHATSAPP");
    expect(firstAvailableChannel({ emailAvailable: true, contacts: { hasEmail: false, hasPhone: false } })).toBeNull();
  });

  it("lastNotifiedLabel uses the Lisbon date", () => {
    expect(lastNotifiedLabel(null)).toBeNull();
    expect(lastNotifiedLabel("nope")).toBeNull();
    // 23:30 UTC in summer is already the next day in Lisbon.
    expect(lastNotifiedLabel("2026-07-08T23:30:00.000Z")).toBe("Último aviso: 09/07/2026");
  });

  it("chargeNotificationContext formats month, amount in € and the overdue status", () => {
    const ctx = chargeNotificationContext(charge());
    expect(ctx).toMatchObject({
      kindLabel: "Mensalidade",
      periodLabel: "dezembro de 2026",
      dueLabel: "08/12/2026",
      isOverdue: true,
      statusLabel: "Em atraso",
    });
    expect(ctx.remainingLabel).toMatch(/25,00\s*€/);
    expect(chargeNotificationContext(charge({ isOverdue: false, status: "PARTIAL" })).statusLabel).toBe("Parcial");
    // A paid charge is never shown as overdue.
    expect(chargeNotificationContext(charge({ status: "PAID", isOverdue: true })).isOverdue).toBe(false);
  });
});

describe("RowIconAction", () => {
  it("has an accessible name and a visible tooltip, and runs the action", () => {
    const onClick = vi.fn();
    render(<RowIconAction label="Enviar notificação" icon={<svg />} onClick={onClick} />);
    const btn = screen.getByRole("button", { name: "Enviar notificação" });
    expect(text(screen.getByRole("tooltip", { hidden: true }))).toContain("Enviar notificação");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("shows a permanent visible label next to the icon («Avisar»)", () => {
    render(
      <RowIconAction
        label="Enviar notificação a Ana Silva"
        visibleLabel="Avisar"
        icon={<svg data-testid="bell" />}
        onClick={vi.fn()}
      />,
    );
    const btn = screen.getByRole("button", { name: "Enviar notificação a Ana Silva" });
    expect(btn.textContent).toContain("Avisar");
    expect(btn.querySelector("[data-testid=bell]")).toBeTruthy();
  });

  it("stays focusable when disabled, explains why, and does nothing on click", () => {
    const onClick = vi.fn();
    render(
      <RowIconAction label="Enviar notificação" icon={<svg />} onClick={onClick} disabledReason="Sem email nem telemóvel." />,
    );
    const btn = screen.getByRole("button", { name: "Enviar notificação" });
    expect(btn.getAttribute("aria-disabled")).toBe("true");
    expect(isDisabled(btn)).toBe(false);
    expect(description(btn)).toBe("Enviar notificação: Sem email nem telemóvel.");
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("SendNotificationModal opened from a payments row", () => {
  beforeEach(() => {
    adminFetch.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/admin/modalities")) return [];
      if (path.startsWith("/api/admin/notifications/preview")) {
        return {
          emailAvailable: true,
          whatsappGroupName: null,
          counts: { total: 1, email: 0, whatsapp: 1, skippedNoEmail: [], skippedNoPhone: [] },
          recipients: [{ id: "m1", fullName: "Ana Silva", hasEmail: false, hasPhone: true }],
          duplicates: [],
          perAthleteVariables: [],
          unknownVariables: [],
          sample: null,
        };
      }
      return {};
    });
  });

  function open(contacts: { hasEmail: boolean; hasPhone: boolean }) {
    return render(
      <SendNotificationModal
        emailAvailable
        preselected={[{ id: "m1", fullName: "Ana Silva" }]}
        initialTemplateKey="payment_reminder"
        contacts={contacts}
        charge={chargeNotificationContext(charge())}
        onClose={vi.fn()}
      />,
    );
  }

  it("shows the charge, hides the club group and disables email when there is no email", () => {
    open({ hasEmail: false, hasPhone: true });
    const ctx = screen.getByRole("region", { name: "Cobrança" });
    expect(text(ctx)).toContain("Cobrança de Ana Silva");
    expect(text(ctx)).toContain("dezembro de 2026");
    expect(text(ctx)).toMatch(/25,00\s*€/);
    expect(text(ctx)).toContain("Em atraso");

    expect(screen.queryByRole("radio", { name: "Grupo do WhatsApp do clube" })).toBeNull();
    const email = screen.getByRole("radio", { name: "Email" });
    expect(isDisabled(email)).toBe(true);
    expect(description(email)).toContain(NO_EMAIL_REASON);
    expect(isDisabled(screen.getByRole("radio", { name: "Email e WhatsApp" }))).toBe(true);
    // First usable channel is picked and the user can still change it.
    const whatsapp = screen.getByRole("radio", { name: "WhatsApp" });
    expect((whatsapp as HTMLInputElement).checked).toBe(true);
    expect(isDisabled(whatsapp)).toBe(false);
  });

  it("disables WhatsApp when there is no valid phone", () => {
    open({ hasEmail: true, hasPhone: false });
    expect(isDisabled(screen.getByRole("radio", { name: "WhatsApp" }))).toBe(true);
    expect((screen.getByRole("radio", { name: "Email" }) as HTMLInputElement).checked).toBe(true);
  });

  it("is pre-filled with the one athlete and the payment reminder template", async () => {
    open({ hasEmail: false, hasPhone: true });
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith("/api/admin/notifications/preview", expect.anything()),
    );
    const [, init] = adminFetch.mock.calls.find(([p]) => p === "/api/admin/notifications/preview") as [
      string,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      channel: "WHATSAPP",
      audience: { type: "MEMBERS", memberIds: ["m1"] },
      templateKey: "payment_reminder",
    });
    expect(text(screen.getByRole("list", { name: "Escolhidos" }))).toContain("Ana Silva");
  });
});

describe("Pagamentos page row action", () => {
  function routes(rows: ChargeRow[]) {
    adminFetch.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/admin/charges/summary")) {
        return {
          period: null,
          kind: null,
          totals: { count: 1, amountCents: 0, paidCents: 0, outstandingCents: 0, overdueCount: 0, overdueCents: 0 },
        };
      }
      if (path.startsWith("/api/admin/charges")) return { items: rows, total: rows.length, page: 1, limit: 50 };
      if (path.startsWith("/api/admin/notifications/preview")) {
        return {
          emailAvailable: true,
          whatsappGroupName: null,
          counts: { total: 1, email: 1, whatsapp: 1, skippedNoEmail: [], skippedNoPhone: [] },
          recipients: [],
          duplicates: [],
          perAthleteVariables: [],
          unknownVariables: [],
          sample: null,
        };
      }
      if (path.startsWith("/api/admin/notifications")) return { items: [], total: 0, page: 1, limit: 20 };
      if (path.startsWith("/api/admin/modalities")) return [];
      if (path.startsWith("/api/admin/members")) return { items: [] };
      return {};
    });
  }

  it("opens «Enviar notificação» for that athlete and charge, and shows the last notification date", async () => {
    routes([
      charge({ lastNotifiedAt: "2026-12-08T10:00:00.000Z" }),
      charge({ id: "c2", memberId: "m2", member: { id: "m2", fullName: "Zé Sem Contactos", hasEmail: false, hasPhone: false } }),
    ]);
    render(<Page />);
    const table = await screen.findByRole("table", { name: "Cobranças" });
    expect(within(table).getByText("Último aviso: 08/12/2026")).toBeTruthy();

    const notifyAna = within(table).getByRole("button", { name: "Enviar notificação a Ana Silva" });
    const notifyZe = within(table).getByRole("button", { name: "Enviar notificação a Zé Sem Contactos" });
    expect(notifyAna.textContent).toContain("Avisar");
    expect(within(table).queryByRole("link", { name: "Avisar no WhatsApp" })).toBeNull();
    // Neither email nor phone: off, with the reason.
    expect(notifyZe.getAttribute("aria-disabled")).toBe("true");
    expect(description(notifyZe)).toContain("Sem email nem telemóvel");
    fireEvent.click(notifyZe);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(notifyAna);
    const dialog = await screen.findByRole("dialog");
    expect(text(within(dialog).getByRole("region", { name: "Cobrança" }))).toContain("Cobrança de Ana Silva");
    expect((within(dialog).getByRole("radio", { name: "Email" }) as HTMLInputElement).checked).toBe(true);
    expect(within(dialog).queryByRole("radio", { name: "Grupo do WhatsApp do clube" })).toBeNull();
  });
});
