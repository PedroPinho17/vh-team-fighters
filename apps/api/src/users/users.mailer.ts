import { Injectable, Logger } from "@nestjs/common";
import { renderRequiredEmail } from "../emails/email-registry";
import { emailAppBase } from "../emails/email-urls";
import { createMailTransport, mailFrom } from "../reminders/mail";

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
   * Wording: «Emails» › Conta criada / Palavra-passe reposta.
   */
  async sendTemporaryPassword(input: {
    to: string;
    name: string;
    temporaryPassword: string;
    kind: CredentialsMailKind;
  }): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      const email = await renderRequiredEmail(
        input.kind === "created" ? "account_created" : "account_password_reset",
        {
          nome: input.name,
          email: input.to,
          palavra_passe: input.temporaryPassword,
          link: `${emailAppBase()}/admin/login`,
        },
      );
      await createMailTransport().sendMail({
        from: mailFrom(),
        to: input.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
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
