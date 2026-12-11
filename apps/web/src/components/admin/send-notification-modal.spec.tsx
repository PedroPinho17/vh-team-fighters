/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.fn();

vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));

import { SendNotificationModal, confirmLabel } from "./send-notification-modal";
import { NotificationQueue } from "./notification-queue";
import { NotificationHistory } from "./notification-history";
import type { NotificationDetail, NotificationPreview } from "@/lib/notifications";

const PREVIEW: NotificationPreview = {
  emailAvailable: true,
  whatsappGroupName: "Atletas VH",
  counts: {
    total: 3,
    email: 2,
    whatsapp: 2,
    skippedNoEmail: [{ id: "c", fullName: "Carla Sem Email" }],
    skippedNoPhone: [{ id: "b", fullName: "Bruno Sem Telefone" }],
  },
  recipients: [],
  duplicates: [],
  perAthleteVariables: [],
  unknownVariables: [],
  sample: { fullName: "Ana Silva", subject: "Pagamento em falta", body: "Olá Ana Silva, faltam 35,00 €." },
};

function detail(over: Partial<NotificationDetail> = {}): NotificationDetail {
  return {
    id: "n1",
    createdAt: "2026-12-08T21:00:00.000Z",
    createdBy: "Pedro",
    channel: "WHATSAPP",
    audienceType: "UNPAID",
    audienceParams: { period: "2026-12" },
    templateKey: "payment_reminder",
    templateLabel: "Lembrete de pagamento",
    subject: null,
    emailCount: 0,
    whatsappCount: 2,
    skippedCount: 1,
    bodyTemplate: "Olá {nome}",
    groupMessage: null,
    groupShareLink: null,
    whatsappGroupName: null,
    recipients: [
      {
        id: "r1",
        memberId: "a",
        fullName: "Ana Silva",
        channel: "WHATSAPP",
        status: "QUEUED",
        destination: "+351912345678",
        renderedSubject: null,
        renderedBody: "Olá Ana",
        error: null,
        sentAt: null,
        openedAt: null,
        whatsappLink: "https://wa.me/351912345678?text=Ol%C3%A1%20Ana",
      },
      {
        id: "r2",
        memberId: "b",
        fullName: "Bruno Costa",
        channel: "WHATSAPP",
        status: "MARKED_SENT",
        destination: "+351913000000",
        renderedSubject: null,
        renderedBody: "Olá Bruno",
        error: null,
        sentAt: "2026-12-08T21:01:00.000Z",
        openedAt: null,
        whatsappLink: "https://wa.me/351913000000?text=x",
      },
      {
        id: "r3",
        memberId: "c",
        fullName: "Carla Sem Telefone",
        channel: "WHATSAPP",
        status: "SKIPPED",
        destination: null,
        renderedSubject: null,
        renderedBody: "Olá Carla",
        error: "Sem telefone válido",
        sentAt: null,
        openedAt: null,
        whatsappLink: null,
      },
    ],
    ...over,
  };
}

let posts: Array<{ path: string; body: Record<string, unknown> }> = [];

function routes(overrides: { preview?: Partial<NotificationPreview>; created?: NotificationDetail } = {}) {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/api/admin/modalities") return [{ id: "m1", name: "Boxe" }];
    if (path.startsWith("/api/admin/members?")) return { items: [{ id: "a", fullName: "Ana Silva" }] };
    if (path === "/api/admin/notifications/preview") {
      posts.push({ path, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return { ...PREVIEW, ...overrides.preview };
    }
    if (path === "/api/admin/notifications" && init?.method === "POST") {
      posts.push({ path, body: JSON.parse(String(init.body)) as Record<string, unknown> });
      return overrides.created ?? detail();
    }
    throw new Error(`unexpected ${path}`);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  adminFetch.mockReset();
  posts = [];
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function flushPreview() {
  await act(async () => {
    vi.advanceTimersByTime(400);
  });
}

describe("SendNotificationModal", () => {
  it("is an xl dialog with the four steps and nothing sent on open", () => {
    routes();
    render(<SendNotificationModal emailAvailable onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog", { name: "Enviar notificação" });
    expect(dialog.getAttribute("data-size")).toBe("xl");
    const steps = within(screen.getByRole("list", { name: "Passos" })).getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual(["1. Canal", "2. Destinatários", "3. Mensagem", "4. Resumo"]);
    expect(adminFetch).not.toHaveBeenCalledWith("/api/admin/notifications", expect.anything());
  });

  it("keeps steps and footer outside the scroll body so canal options are not clipped", () => {
    routes();
    render(<SendNotificationModal emailAvailable onClose={vi.fn()} />);
    const chrome = document.querySelector("[data-modal-chrome]");
    const body = document.querySelector("[data-modal-body]");
    const footer = document.querySelector("[data-modal-actions-bar]");
    expect(chrome).toBeTruthy();
    expect(chrome?.querySelector('[aria-label="Passos"]')).toBeTruthy();
    expect(body?.contains(chrome!)).toBe(false);
    expect(footer?.querySelector("[data-modal-actions]")).toBeTruthy();
    expect(body?.className).toContain("overflow-y-auto");
    expect(body?.className).toContain("min-h-0");
    expect(screen.getByRole("radio", { name: "Email e WhatsApp" })).toBeTruthy();
  });

  it("disables email with a link to Módulos when the module is off", () => {
    routes();
    render(<SendNotificationModal emailAvailable={false} onClose={vi.fn()} />);
    expect((screen.getByRole("radio", { name: "Email" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("radio", { name: "WhatsApp" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getAllByRole("link", { name: "Abrir Módulos" })[0].getAttribute("href")).toBe("/admin/modulos");
  });

  it("shows live counts and the people left out, then the sample and summary", async () => {
    routes();
    render(<SendNotificationModal emailAvailable defaultPeriod="2026-12" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: "Email e WhatsApp" }));
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    await screen.findByText("2 contactos em falta (ficam de fora)");
    expect(screen.getByText("Carla Sem Email")).toBeTruthy();
    expect(screen.getByText("Bruno Sem Telefone")).toBeTruthy();
    expect(posts[0].body).toMatchObject({
      channel: "EMAIL_AND_WHATSAPP",
      audience: { type: "UNPAID", period: "2026-12" },
      templateKey: "payment_reminder",
    });

    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    expect((screen.getByLabelText(/Assunto do email/) as HTMLInputElement).value).not.toBe("");
    await flushPreview();
    expect(await screen.findAllByText("Como fica para Ana Silva")).toHaveLength(1);
    expect(screen.getByText("Olá Ana Silva, faltam 35,00 €.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    expect(screen.getByRole("button", { name: "Enviar 2 emails e criar lista do WhatsApp (2)" })).toBeTruthy();
  });

  it("inserts a variable at the caret and counts characters", async () => {
    routes();
    render(<SendNotificationModal emailAvailable={false} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    await screen.findByText("Pessoas");
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    const body = screen.getByLabelText(/^Mensagem/) as HTMLTextAreaElement;
    fireEvent.change(body, { target: { value: "Olá !" } });
    body.setSelectionRange(4, 4);
    fireEvent.click(screen.getByRole("button", { name: "{nome}" }));
    expect(body.value).toBe("Olá {nome}!");
    expect(screen.getByText("11 caracteres")).toBeTruthy();
  });

  it("warns about duplicates without blocking", async () => {
    routes({ preview: { duplicates: [{ memberId: "a", fullName: "Ana Silva", sentAt: "2026-12-08T10:00:00Z" }] } });
    render(<SendNotificationModal emailAvailable onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    await screen.findByText("Pessoas");
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    expect(
      await screen.findByText("1 pessoa já recebeu um aviso de pagamento deste período nas últimas 24 horas."),
    ).toBeTruthy();
    expect((screen.getByRole("button", { name: "Enviar 2 emails" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("preselects the athlete from the detail and sends to them only", async () => {
    const onCreated = vi.fn();
    routes({ created: detail() });
    render(
      <SendNotificationModal
        emailAvailable={false}
        preselected={[{ id: "a", fullName: "Ana Silva" }]}
        onClose={vi.fn()}
        onCreated={onCreated}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    expect((screen.getByLabelText("Quem recebe") as HTMLSelectElement).value).toBe("MEMBERS");
    expect(within(screen.getByRole("list", { name: "Escolhidos" })).getByText("Ana Silva")).toBeTruthy();
    await flushPreview();
    await screen.findByText("Pessoas");
    const memberSearch = adminFetch.mock.calls.find(
      (c) => typeof c[0] === "string" && String(c[0]).startsWith("/api/admin/members?"),
    );
    expect(String(memberSearch?.[0])).toContain("status=ACTIVE");
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    // «Aviso geral» starts empty: the admin writes the notice.
    expect((screen.getByRole("button", { name: "Seguinte" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Mensagem/), { target: { value: "Olá {nome}, treino às 19h." } });
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    fireEvent.click(await screen.findByRole("button", { name: "Criar lista do WhatsApp (2)" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const create = posts.find((p) => p.path === "/api/admin/notifications");
    expect(create?.body).toMatchObject({ channel: "WHATSAPP", audience: { type: "MEMBERS", memberIds: ["a"] } });
    expect(create?.body.subject).toBeUndefined();
    expect(await screen.findByText("1 de 2")).toBeTruthy();
  });

  it("«Por modalidade»: «Selecionar todas» and «Nenhuma» fill and clear the audience modalities", async () => {
    adminFetch.mockImplementation(async (path: string) => {
      if (path === "/api/admin/modalities") {
        return [
          { id: "m1", name: "Boxe" },
          { id: "m2", name: "Kickboxing" },
        ];
      }
      if (path === "/api/admin/notifications/preview") return PREVIEW;
      throw new Error(`unexpected ${path}`);
    });
    render(<SendNotificationModal emailAvailable={false} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    fireEvent.change(screen.getByLabelText("Quem recebe"), { target: { value: "MODALITIES" } });
    const shortcuts = await screen.findByRole("group", { name: "Atalhos para modalidades" });
    const tick = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
    fireEvent.click(within(shortcuts).getByRole("button", { name: "Selecionar todas" }));
    expect([tick("Boxe").checked, tick("Kickboxing").checked]).toEqual([true, true]);
    fireEvent.click(within(shortcuts).getByRole("button", { name: "Nenhuma" }));
    expect([tick("Boxe").checked, tick("Kickboxing").checked]).toEqual([false, false]);
  });

  it("MemberPicker requests only ACTIVE athletes and shows the empty copy", async () => {
    adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === "/api/admin/modalities") return [];
      if (path.startsWith("/api/admin/members?")) return { items: [] };
      if (path === "/api/admin/notifications/preview") {
        posts.push({ path, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
        return {
          ...PREVIEW,
          counts: { ...PREVIEW.counts, total: 0, email: 0, whatsapp: 0, skippedNoEmail: [], skippedNoPhone: [] },
        };
      }
      throw new Error(`unexpected ${path}`);
    });
    render(<SendNotificationModal emailAvailable={false} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    fireEvent.change(screen.getByLabelText("Quem recebe"), { target: { value: "MEMBERS" } });
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    const memberCall = adminFetch.mock.calls.find(
      (c) => typeof c[0] === "string" && String(c[0]).startsWith("/api/admin/members?"),
    );
    expect(String(memberCall?.[0])).toContain("status=ACTIVE");
    expect(await screen.findByText("Nenhum atleta ativo encontrado.")).toBeTruthy();
  });

  it("removes archived preselected recipients and shows the notice", async () => {
    adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === "/api/admin/modalities") return [];
      if (path.startsWith("/api/admin/members?")) return { items: [] };
      if (path === "/api/admin/notifications/preview") {
        posts.push({ path, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
        return {
          ...PREVIEW,
          excludedArchivedCount: 1,
          counts: { ...PREVIEW.counts, total: 0, email: 0, whatsapp: 0, skippedNoEmail: [], skippedNoPhone: [] },
          recipients: [],
        };
      }
      throw new Error(`unexpected ${path}`);
    });
    render(
      <SendNotificationModal
        emailAvailable={false}
        preselected={[{ id: "left-1", fullName: "Ex Arquivado" }]}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    expect(within(screen.getByRole("list", { name: "Escolhidos" })).getByText("Ex Arquivado")).toBeTruthy();
    await flushPreview();
    expect(await screen.findByText("1 atleta arquivado foi retirado dos destinatários.")).toBeTruthy();
    expect(screen.queryByText("Ex Arquivado")).toBeNull();
  });

  it("shows the plural archived-removed notice", async () => {
    adminFetch.mockImplementation(async (path: string) => {
      if (path === "/api/admin/modalities") return [];
      if (path.startsWith("/api/admin/members?")) return { items: [] };
      if (path === "/api/admin/notifications/preview") {
        return {
          ...PREVIEW,
          excludedArchivedCount: 3,
          counts: { ...PREVIEW.counts, total: 0, email: 0, whatsapp: 0, skippedNoEmail: [], skippedNoPhone: [] },
          recipients: [],
        };
      }
      throw new Error(`unexpected ${path}`);
    });
    render(
      <SendNotificationModal
        emailAvailable={false}
        preselected={[
          { id: "l1", fullName: "A" },
          { id: "l2", fullName: "B" },
          { id: "l3", fullName: "C" },
        ]}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    expect(await screen.findByText("3 atletas arquivados foram retirados dos destinatários.")).toBeTruthy();
  });

  it("club group: only «Aviso geral», no per-athlete variables, no recipients step", async () => {
    routes({ preview: { counts: { total: 0, email: 0, whatsapp: 0, skippedNoEmail: [], skippedNoPhone: [] } } });
    render(<SendNotificationModal emailAvailable onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: "Grupo do WhatsApp do clube" }));
    expect(within(screen.getByRole("list", { name: "Passos" })).getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    const template = screen.getByLabelText("Modelo") as HTMLSelectElement;
    expect(Array.from(template.options).map((o) => o.value)).toEqual(["general"]);
    expect(screen.queryByRole("button", { name: "{nome}" })).toBeNull();
    expect(screen.getByRole("button", { name: "{clube}" })).toBeTruthy();
    const body = screen.getByLabelText(/^Mensagem/);
    fireEvent.change(body, { target: { value: "Olá {nome}" } });
    expect(screen.getByText(/No grupo não podem ser usadas variáveis de cada atleta \(\{nome\}\)/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Seguinte" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(body, { target: { value: "Treino cancelado amanhã." } });
    expect((screen.getByRole("button", { name: "Seguinte" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("offers «Notificação na app» only when someone has a device, and sends it as an extra", async () => {
    const onCreated = vi.fn();
    adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path === "/api/admin/modalities") return [];
      if (path === "/api/admin/notifications/preview") {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        posts.push({ path, body });
        return {
          ...PREVIEW,
          pushAvailable: true,
          pushReachable: 1,
          counts: { ...PREVIEW.counts, push: body.push ? 1 : 0 },
        };
      }
      if (path === "/api/admin/notifications" && init?.method === "POST") {
        posts.push({ path, body: JSON.parse(String(init.body)) as Record<string, unknown> });
        return detail();
      }
      throw new Error(`unexpected ${path}`);
    });
    render(
      <SendNotificationModal
        emailAvailable={false}
        preselected={[{ id: "a", fullName: "Ana Silva" }]}
        onClose={vi.fn()}
        onCreated={onCreated}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    await screen.findByText("Pessoas");
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    fireEvent.change(screen.getByLabelText(/^Mensagem/), { target: { value: "Treino às 19h." } });
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    const option = (await screen.findByRole("checkbox", { name: /Notificação na app/ })) as HTMLInputElement;
    expect(option.checked).toBe(false);
    expect(document.getElementById("notification-push-hint")?.textContent).toContain("para 1 pessoa");
    fireEvent.click(option);
    await flushPreview();
    fireEvent.click(await screen.findByRole("button", { name: "Criar lista do WhatsApp (2) + 1 na app" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const create = posts.find((p) => p.path === "/api/admin/notifications");
    expect(create?.body).toMatchObject({ channel: "WHATSAPP", push: true });
  });

  it("hides «Notificação na app» when push is off on the server", async () => {
    routes({ preview: { pushAvailable: false, pushReachable: 3 } });
    render(<SendNotificationModal emailAvailable={false} preselected={[{ id: "a", fullName: "Ana Silva" }]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    await screen.findByText("Pessoas");
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    fireEvent.change(screen.getByLabelText(/^Mensagem/), { target: { value: "Treino às 19h." } });
    fireEvent.click(screen.getByRole("button", { name: "Seguinte" }));
    await flushPreview();
    await screen.findByRole("button", { name: "Criar lista do WhatsApp (2)" });
    expect(screen.queryByRole("checkbox", { name: /Notificação na app/ })).toBeNull();
    expect(posts.every((p) => p.body.push === undefined)).toBe(true);
  });

  it("labels the confirm button per channel", () => {
    expect(confirmLabel("EMAIL", { ...PREVIEW, counts: { ...PREVIEW.counts, push: 2 } })).toBe("Enviar 2 emails + 2 na app");
    expect(confirmLabel("EMAIL", PREVIEW)).toBe("Enviar 2 emails");
    expect(confirmLabel("WHATSAPP", PREVIEW)).toBe("Criar lista do WhatsApp (2)");
    expect(confirmLabel("WHATSAPP_GROUP", null)).toBe("Guardar e abrir mensagem");
  });
});

describe("NotificationQueue", () => {
  it("shows «x de y», opens WhatsApp (marks Aberto) and marks as sent", async () => {
    vi.useRealTimers();
    let current = detail();
    const onChange = vi.fn((next: NotificationDetail) => {
      current = next;
    });
    adminFetch.mockImplementation(async (_path: string, init?: RequestInit) => {
      const { status } = JSON.parse(String(init?.body)) as { status: string };
      return { status, sentAt: status === "MARKED_SENT" ? "2026-12-08T21:05:00Z" : null, openedAt: null };
    });
    const { rerender } = render(<NotificationQueue detail={current} onChange={onChange} />);
    expect(screen.getByText("1 de 2")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Abrir WhatsApp de Ana Silva" });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/351912345678\?text=/);
    expect(link.getAttribute("target")).toBe("_blank");
    fireEvent.click(link);
    await waitFor(() =>
      expect(adminFetch).toHaveBeenCalledWith(
        "/api/admin/notifications/n1/recipients/r1",
        expect.objectContaining({ method: "PATCH", body: JSON.stringify({ status: "OPENED" }) }),
      ),
    );
    await waitFor(() => expect(current.recipients[0].status).toBe("OPENED"));
    rerender(<NotificationQueue detail={current} onChange={onChange} />);
    expect(screen.getByText("Aberto")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Marcar como enviado: Ana Silva" }));
    await waitFor(() => expect(current.recipients[0].status).toBe("MARKED_SENT"));
    rerender(<NotificationQueue detail={current} onChange={onChange} />);
    expect(screen.getByText("2 de 2")).toBeTruthy();
    expect(screen.getByText("Sem contacto")).toBeTruthy();
  });

  it("group: copy message and share link, with the saved group name", async () => {
    vi.useRealTimers();
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(
      <NotificationQueue
        detail={detail({
          channel: "WHATSAPP_GROUP",
          audienceType: "WHATSAPP_GROUP",
          recipients: [],
          groupMessage: "Treino cancelado.",
          groupShareLink: "https://wa.me/?text=Treino%20cancelado.",
          whatsappGroupName: "Atletas VH",
        })}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText("«Atletas VH»")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Abrir WhatsApp" }).getAttribute("href")).toBe(
      "https://wa.me/?text=Treino%20cancelado.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Copiar mensagem" }));
    await screen.findByRole("button", { name: "Mensagem copiada" });
    expect(writeText).toHaveBeenCalledWith("Treino cancelado.");
  });
});

describe("NotificationHistory", () => {
  it("lists past notifications and resumes an open WhatsApp list", async () => {
    vi.useRealTimers();
    adminFetch.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/admin/notifications?")) {
        return { items: [{ ...detail(), whatsappPending: 1 }], total: 1 };
      }
      if (path === "/api/admin/notifications/n1") return detail();
      throw new Error(`unexpected ${path}`);
    });
    render(<NotificationHistory />);
    expect(await screen.findByText("Lembrete de pagamento · WhatsApp")).toBeTruthy();
    expect(screen.getByText(/Pagamento em falta \(dezembro de 2026\)/)).toBeTruthy();
    expect(screen.getByText("1 por enviar no WhatsApp")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("1 de 2")).toBeTruthy();
  });

  it("has an empty state", async () => {
    vi.useRealTimers();
    adminFetch.mockResolvedValue({ items: [], total: 0 });
    render(<NotificationHistory />);
    expect(await screen.findByText(/Ainda não foram enviadas notificações/)).toBeTruthy();
  });
});
