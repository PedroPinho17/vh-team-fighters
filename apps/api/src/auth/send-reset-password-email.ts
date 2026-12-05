import { Logger } from "@nestjs/common";
import * as nodemailer from "nodemailer";

const logger = new Logger("SendResetPasswordEmail");

function smtpSecure(port: number): boolean {
  const raw = process.env.SMTP_SECURE?.trim().toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return port === 465;
}

/**
 * Better Auth `sendResetPassword` handler. Uses the same SMTP_* vars as UsersMailer.
 * Never throws to the auth caller (Better Auth already returned a generic message).
 */
export async function sendResetPasswordEmail(input: {
  to: string;
  name: string;
  url: string;
}): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) {
    logger.warn("SMTP_HOST em falta — email de reposição de palavra-passe não enviado.");
    return;
  }
  try {
    const port = Number(process.env.SMTP_PORT ?? 587);
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: smtpSecure(port),
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM ?? "noreply@vhteamfighters.local",
      to: input.to,
      subject: "Repor palavra-passe — VH Team Fighters",
      text: [
        `Olá ${input.name || "utilizador"},`,
        "",
        "Recebemos um pedido para repor a palavra-passe da tua conta no backoffice do VH Team Fighters.",
        "Se foste tu, abre o link abaixo (válido durante cerca de uma hora):",
        "",
        input.url,
        "",
        "Se não pediste esta alteração, podes ignorar este email.",
      ].join("\n"),
    });
  } catch (error) {
    logger.warn(
      `Não foi possível enviar o email de reposição: ${error instanceof Error ? error.name : "erro"}`,
    );
  }
}
