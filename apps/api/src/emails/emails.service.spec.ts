import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultEmailContent } from "@vh/shared";
import { renderRequiredEmail, setEmailRenderer } from "./email-registry";
import { EmailsService, instagramUrlFrom } from "./emails.service";

function makeService(opts: { template?: Record<string, unknown> | null; layout?: Record<string, unknown> | null } = {}) {
  const templates = { findOneBy: vi.fn(async () => opts.template ?? null) };
  const layouts = { findOneBy: vi.fn(async () => opts.layout ?? null) };
  const siteSettings = { find: vi.fn(async () => [{ clubName: "VH Team Fighters" }]) };
  const siteHome = { find: vi.fn(async () => [{ logoKey: "branding/logo.png" }]) };
  const media = { ensureEmailSafeImage: vi.fn(async (k: string) => k) };
  const service = new EmailsService(
    templates as never,
    layouts as never,
    siteSettings as never,
    siteHome as never,
    { add: vi.fn() } as never,
    { client: null } as never,
    media as never,
  );
  service.onModuleInit();
  return service;
}

afterEach(() => setEmailRenderer(null));

describe("EmailsService.render (used by every sender)", () => {
  it("uses the original wording when nothing was edited, with the site logo", async () => {
    const out = await makeService().render("payment_overdue", { nome: "Ana", tipo: "mensalidade" });
    expect(out?.subject).toBe("Pagamento em atraso: mensalidade de {periodo}");
    expect(out?.html).toContain("Olá Ana,");
    expect(out?.html).toMatch(/src="[^"]+\/branding\/logo\.png"/);
  });

  it("uses the edited content", async () => {
    const out = await makeService({
      template: { key: "payment_overdue", subject: "Atenção, {nome}", preheader: "", signature: "", blocks: [{ type: "paragraph", text: "Editado" }], enabled: true },
    }).render("payment_overdue", { nome: "Ana" });
    expect(out?.subject).toBe("Atenção, Ana");
    expect(out?.text).toContain("Editado");
  });

  it("returns null for a disabled optional email (nothing is sent)", async () => {
    const out = await makeService({
      template: { key: "payment_overdue", ...defaultEmailContent("payment_overdue"), enabled: false },
    }).render("payment_overdue", {});
    expect(out).toBeNull();
  });

  it("uses the email logo instead of the site one when set", async () => {
    const out = await makeService({
      layout: {
        logoKey: "branding/email.png",
        headerImageKey: null,
        primaryColor: "#1d4ed8",
        footerText: null,
        instagramUrl: null,
        facebookUrl: null,
        websiteUrl: null,
        whatsappNumber: null,
        legalNote: null,
        theme: "light",
        logoPosition: "center",
        logoSize: "medium",
        footerImageKey: null,
        footerImagePosition: "center",
        footerImageLinkUrl: null,
        textAlign: "left",
        signature: "Cumprimentos,\nVH Team Fighters",
        updatedAt: new Date(),
      },
    }).render("password_reset", { nome: "Rui", link: "http://localhost:3000/admin/reset-password?token=t" });
    expect(out?.html).toMatch(/src="[^"]+\/branding\/email\.png"/);
    expect(out?.html).toContain("background:#1d4ed8");
    // localhost never reaches an email
    expect(out?.html).toContain('href="http://127.0.0.1:3000/admin/reset-password?token=t"');
  });
});

describe("account emails from Better Auth", () => {
  it("use the editable template once EmailsService is up", async () => {
    const service = makeService({
      template: { key: "password_reset", subject: "Nova palavra-passe", preheader: "", signature: "", blocks: [{ type: "button", label: "Ir", href: "{link}" }], enabled: true },
    });
    expect(service).toBeDefined();
    const out = await renderRequiredEmail("password_reset", { nome: "Rui", link: "https://vhteamfighters.pt/r?t=1" });
    expect(out.subject).toBe("Nova palavra-passe");
  });

  it("fall back to the original wording if the template cannot be read", async () => {
    setEmailRenderer(async () => {
      throw new Error("db down");
    });
    const out = await renderRequiredEmail("password_reset", { nome: "Rui", link: "https://vhteamfighters.pt/r?t=1" });
    expect(out.subject).toBe("Repor palavra-passe — VH Team Fighters");
    expect(out.html).toContain('href="https://vhteamfighters.pt/r?t=1"');
  });

  it("work before Nest starts (no renderer registered)", async () => {
    const out = await renderRequiredEmail("password_reset", { nome: "", link: "https://vhteamfighters.pt/r?t=1" });
    expect(out.text).toContain("Repor palavra-passe: https://vhteamfighters.pt/r?t=1");
  });
});

describe("instagramUrlFrom", () => {
  it("accepts a handle, a profile address or a URL", () => {
    expect(instagramUrlFrom("@vhteamfighters")).toBe("https://instagram.com/vhteamfighters");
    expect(instagramUrlFrom("instagram.com/vhteamfighters/")).toBe("https://instagram.com/vhteamfighters");
    expect(instagramUrlFrom("https://www.instagram.com/vh.team")).toBe("https://instagram.com/vh.team");
    expect(instagramUrlFrom("javascript:alert(1)")).toBeNull();
    expect(instagramUrlFrom("")).toBeNull();
  });
});
