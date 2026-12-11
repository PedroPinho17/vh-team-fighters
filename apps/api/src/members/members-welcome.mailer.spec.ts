import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MembersWelcomeMailer } from "./members-welcome.mailer";

const { renderAppEmail, emailAppBase, createMailTransport, mailFrom, isSmtpConfigured, mailRecipient } =
  vi.hoisted(() => ({
    renderAppEmail: vi.fn(),
    emailAppBase: vi.fn(() => "https://example.pt"),
    createMailTransport: vi.fn(),
    mailFrom: vi.fn(async () => "clube@example.pt"),
    isSmtpConfigured: vi.fn(async () => Boolean(process.env.SMTP_HOST?.trim())),
    mailRecipient: (address: string, name?: string | null) => {
      const cleaned = (name ?? "").replace(/[\r\n<>"'`,]+/g, " ").replace(/\s+/g, " ").trim();
      return cleaned ? { name: cleaned, address } : address;
    },
  }));

vi.mock("../emails/email-registry", () => ({ renderAppEmail }));
vi.mock("../emails/email-urls", () => ({ emailAppBase }));
vi.mock("../reminders/mail", () => ({
  createMailTransport,
  mailFrom,
  isSmtpConfigured,
  mailRecipient,
}));

describe("MembersWelcomeMailer", () => {
  const modalities = { find: vi.fn() };
  const sendMail = vi.fn();
  let mailer: MembersWelcomeMailer;
  const prevSmtp = process.env.SMTP_HOST;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SMTP_HOST = "127.0.0.1";
    isSmtpConfigured.mockImplementation(async () => Boolean(process.env.SMTP_HOST?.trim()));
    createMailTransport.mockResolvedValue({ sendMail });
    renderAppEmail.mockResolvedValue({
      subject: "Bem-vindo",
      text: "Olá",
      html: "<p>Olá</p>",
    });
    modalities.find.mockResolvedValue([
      { id: "m1", name: "Kickboxing" },
      { id: "m2", name: "Muay Thai" },
    ]);
    mailer = new MembersWelcomeMailer(modalities as never);
  });

  afterEach(() => {
    if (prevSmtp === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = prevSmtp;
  });

  it("isEnabled is true only when SMTP is configured", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    await expect(mailer.isEnabled()).resolves.toBe(true);
    process.env.SMTP_HOST = "  ";
    await expect(mailer.isEnabled()).resolves.toBe(false);
    delete process.env.SMTP_HOST;
    await expect(mailer.isEnabled()).resolves.toBe(false);
  });

  it("skips when SMTP is off or the address is empty", async () => {
    process.env.SMTP_HOST = "";
    await mailer.sendAthleteWelcome({
      to: "ana@example.pt",
      fullName: "Ana",
      modalityIds: ["m1"],
      registration: { mode: "CHARGE" },
      billing: { registration: "created", monthly: "created" },
    });
    expect(renderAppEmail).not.toHaveBeenCalled();

    process.env.SMTP_HOST = "127.0.0.1";
    await mailer.sendAthleteWelcome({
      to: "  ",
      fullName: "Ana",
      modalityIds: ["m1"],
      registration: null,
      billing: null,
    });
    expect(renderAppEmail).not.toHaveBeenCalled();
  });

  it("sends athlete_welcome with modalities and a registration/mensalidade summary", async () => {
    await mailer.sendAthleteWelcome({
      to: " ana@example.pt ",
      fullName: " Ana Silva ",
      modalityIds: ["m2", "m1"],
      registration: { mode: "CHARGE" },
      billing: { registration: "created", monthly: "created" },
    });

    expect(renderAppEmail).toHaveBeenCalledWith(
      "athlete_welcome",
      expect.objectContaining({
        nome: "Ana Silva",
        modalidades: "Kickboxing, Muay Thai",
        resumo: expect.stringContaining("taxa de inscrição"),
        link_site: "https://example.pt",
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: { name: "Ana Silva", address: "ana@example.pt" },
        subject: "Bem-vindo",
        text: "Olá",
        html: "<p>Olá</p>",
      }),
    );
  });

  it("covers legacy, exempt and skipped monthly copy, and empty modalities", async () => {
    modalities.find.mockResolvedValue([]);
    await mailer.sendAthleteWelcome({
      to: "ana@example.pt",
      fullName: "Ana",
      modalityIds: [],
      registration: { mode: "LEGACY" },
      billing: { registration: "waived", monthly: "skipped" },
    });
    expect(renderAppEmail).toHaveBeenCalledWith(
      "athlete_welcome",
      expect.objectContaining({
        modalidades: "—",
        resumo: expect.stringMatching(/anterior à app.*já estava registada/s),
      }),
    );

    await mailer.sendAthleteWelcome({
      to: "ana@example.pt",
      fullName: "Ana",
      modalityIds: ["gone"],
      registration: { mode: "EXEMPT", reason: "Isento" },
      billing: null,
    });
    expect(renderAppEmail).toHaveBeenLastCalledWith(
      "athlete_welcome",
      expect.objectContaining({
        modalidades: "—",
        resumo: expect.stringContaining("Inscrição isenta"),
      }),
    );
  });

  it("does not throw when render or SMTP fails", async () => {
    renderAppEmail.mockResolvedValueOnce(null);
    await expect(
      mailer.sendAthleteWelcome({
        to: "ana@example.pt",
        fullName: "Ana",
        modalityIds: [],
        registration: null,
        billing: null,
      }),
    ).resolves.toBeUndefined();
    expect(sendMail).not.toHaveBeenCalled();

    renderAppEmail.mockResolvedValueOnce({ subject: "x", text: "y", html: "z" });
    sendMail.mockRejectedValueOnce(new Error("smtp down"));
    await expect(
      mailer.sendAthleteWelcome({
        to: "ana@example.pt",
        fullName: "Ana",
        modalityIds: [],
        registration: null,
        billing: null,
      }),
    ).resolves.toBeUndefined();
  });
});
