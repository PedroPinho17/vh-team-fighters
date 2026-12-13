import { Logger } from "@nestjs/common";
import { renderRequiredEmail } from "../emails/email-registry";
import { createMailTransport, isSmtpConfigured, mailFrom, mailRecipient } from "../reminders/mail";
import { authTwoFactorOptions } from "./auth.config";

const logger = new Logger("SendTwoFactorCodeEmail");

/**
 * Better Auth `twoFactor` `otpOptions.sendOTP` handler: emails the 6-digit second-factor code
 * with the «Código de acesso por email» template (original wording as a fallback).
 * Never throws to the auth caller and never logs the code.
 */
export async function sendTwoFactorCodeEmail(input: {
  to: string;
  name: string;
  code: string;
}): Promise<void> {
  if (!(await isSmtpConfigured())) {
    logger.warn("SMTP em falta — código de acesso por email não enviado.");
    return;
  }
  try {
    const email = await renderRequiredEmail("two_factor_code", {
      nome: input.name || "utilizador",
      codigo: input.code,
      minutos: String(authTwoFactorOptions.otpOptions.period),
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
      `Não foi possível enviar o código de acesso: ${error instanceof Error ? error.name : "erro"}`,
    );
  }
}
