import { Logger } from "@nestjs/common";
import { renderRequiredEmail } from "../emails/email-registry";
import { createMailTransport, isSmtpConfigured, mailFrom, mailRecipient } from "../reminders/mail";

const logger = new Logger("SendResetPasswordEmail");

/**
 * Better Auth `sendResetPassword` handler. Uses the shared SMTP resolver
 * and the «Repor palavra-passe» template from «Emails» (original wording as a fallback).
 * Never throws to the auth caller (Better Auth already returned a generic message).
 */
export async function sendResetPasswordEmail(input: {
  to: string;
  name: string;
  url: string;
}): Promise<void> {
  if (!(await isSmtpConfigured())) {
    logger.warn("SMTP em falta — email de reposição de palavra-passe não enviado.");
    return;
  }
  try {
    const email = await renderRequiredEmail("password_reset", {
      nome: input.name || "utilizador",
      link: input.url,
    });
    const transport = await createMailTransport();
    await transport.sendMail({
      from: await mailFrom(),
      to: mailRecipient(input.to, input.name),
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
