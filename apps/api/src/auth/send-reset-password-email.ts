import { Logger } from "@nestjs/common";
import { renderRequiredEmail } from "../emails/email-registry";
import { createMailTransport, mailFrom } from "../reminders/mail";

const logger = new Logger("SendResetPasswordEmail");

/**
 * Better Auth `sendResetPassword` handler. Uses the same SMTP_* vars as every other email
 * and the «Repor palavra-passe» template from «Emails» (original wording as a fallback).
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
    const email = await renderRequiredEmail("password_reset", {
      nome: input.name || "utilizador",
      link: input.url,
    });
    await createMailTransport().sendMail({
      from: mailFrom(),
      to: input.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
  } catch (error) {
    logger.warn(
      `Não foi possível enviar o email de reposição: ${error instanceof Error ? error.name : "erro"}`,
    );
  }
}
