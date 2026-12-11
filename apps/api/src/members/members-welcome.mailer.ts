import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { Modality } from "@vh/database";
import { renderAppEmail } from "../emails/email-registry";
import { emailAppBase } from "../emails/email-urls";
import { createMailTransport, isSmtpConfigured, mailFrom, mailRecipient } from "../reminders/mail";
import type { RegistrationOption } from "../billing/billing-automation.service";

export type AthleteWelcomeBilling = {
  registration: "created" | "waived" | "skipped";
  monthly: "created" | "skipped";
} | null;

function welcomeResumo(registration: RegistrationOption | null, billing: AthleteWelcomeBilling): string {
  const bits: string[] = [];
  if (registration?.mode === "CHARGE") {
    bits.push("A taxa de inscrição ficará registada para pagamento no clube.");
  } else if (registration?.mode === "LEGACY") {
    bits.push("Inscrição anterior à app: não é cobrada taxa de inscrição.");
  } else if (registration?.mode === "EXEMPT") {
    bits.push("Inscrição isenta: não é cobrada taxa de inscrição.");
  }
  if (billing?.monthly === "created") {
    bits.push("A mensalidade deste mês foi registada.");
  } else if (billing?.monthly === "skipped") {
    bits.push("A mensalidade deste mês já estava registada.");
  }
  return bits.join(" ") || "O clube entrará em contacto para os próximos passos.";
}

@Injectable()
export class MembersWelcomeMailer {
  private readonly logger = new Logger(MembersWelcomeMailer.name);

  constructor(@InjectRepository(Modality) private readonly modalities: Repository<Modality>) {}

  async isEnabled(): Promise<boolean> {
    return isSmtpConfigured();
  }

  /**
   * «Emails» › Boas-vindas ao clube. Optional template — skipped when disabled in «Emails».
   * Never throws; member creation must not depend on SMTP.
   */
  async sendAthleteWelcome(input: {
    to: string;
    fullName: string;
    modalityIds: string[];
    registration: RegistrationOption | null;
    billing: AthleteWelcomeBilling;
  }): Promise<void> {
    if (!(await this.isEnabled())) return;
    const to = input.to.trim();
    if (!to) return;
    try {
      const names =
        input.modalityIds.length === 0
          ? "—"
          : (
              await this.modalities.find({
                where: { id: In(input.modalityIds) },
                select: ["id", "name"],
                order: { name: "ASC" },
              })
            )
              .map((m) => m.name)
              .join(", ") || "—";
      const email = await renderAppEmail("athlete_welcome", {
        nome: input.fullName.trim(),
        modalidades: names,
        resumo: welcomeResumo(input.registration, input.billing),
        link_site: emailAppBase(),
      });
      if (!email) return;
      const transport = await createMailTransport();
      await transport.sendMail({
        from: await mailFrom(),
        to: mailRecipient(to, input.fullName),
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
    } catch (error) {
      this.logger.warn(
        `Não foi possível enviar o email de boas-vindas: ${error instanceof Error ? error.name : "erro"}`,
      );
    }
  }
}