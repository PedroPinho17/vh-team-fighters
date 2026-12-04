import { Injectable, Logger } from "@nestjs/common";
import * as nodemailer from "nodemailer";

function smtpSecure(port: number): boolean {
  const raw = process.env.SMTP_SECURE?.trim().toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return port === 465;
}

export type CredentialsMailKind = "created" | "reset";

/** Sends temporary credentials by e-mail when SMTP is configured (SMTP_HOST set). */
@Injectable()
export class UsersMailer {
  private readonly logger = new Logger(UsersMailer.name);

  get enabled(): boolean {
    return Boolean(process.env.SMTP_HOST?.trim());
  }

  /**
   * True when the message was handed to the SMTP server. Never throws and never logs the
   * password — on any failure the caller shows the temporary password to the Super Admin instead.
   */
  async sendTemporaryPassword(input: {
    to: string;
    name: string;
    temporaryPassword: string;
    kind: CredentialsMailKind;
  }): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      const port = Number(process.env.SMTP_PORT ?? 587);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: smtpSecure(port),
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      });
      const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
      const intro =
        input.kind === "created"
          ? "Foi criada uma conta para ti no backoffice do VH Team Fighters."
          : "A tua password do backoffice do VH Team Fighters foi reposta.";
      await transporter.sendMail({
        from: process.env.SMTP_FROM ?? "noreply@vhteamfighters.local",
        to: input.to,
        subject:
          input.kind === "created"
            ? "A tua conta VH Team Fighters"
            : "Password reposta — VH Team Fighters",
        text: [
          `Olá ${input.name},`,
          "",
          intro,
          `Email: ${input.to}`,
          `Password temporária: ${input.temporaryPassword}`,
          "",
          `Entra em ${appUrl}/admin/login — vais ser obrigado(a) a escolher uma nova password no primeiro acesso.`,
        ].join("\n"),
      });
      return true;
    } catch (error) {
      // Message only: the error object may echo the mail body.
      this.logger.warn(
        `Não foi possível enviar o email de credenciais: ${error instanceof Error ? error.name : "erro"}`,
      );
      return false;
    }
  }
}
