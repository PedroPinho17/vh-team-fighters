import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { Repository } from "typeorm";
import { Enrollment, EnrollmentStatus } from "@vh/database";
import { isSafeEmailLink } from "@vh/shared";
import { renderRequiredEmail } from "../emails/email-registry";
import { emailAppBase } from "../emails/email-urls";
import { createMailTransport, mailFrom, mailRecipient } from "../reminders/mail";

export const ENROLLMENT_QUEUE = "enrollment-email";

const REPLY_TO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Build a tel: href the email renderer accepts, or empty when the phone is unusable. */
export function enrollmentTelHref(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  if (!digits) return "";
  const href = digits.startsWith("+") ? `tel:${digits}` : `tel:${digits}`;
  return isSafeEmailLink(href) ? href : "";
}

@Processor(ENROLLMENT_QUEUE)
export class EnrollmentEmailProcessor extends WorkerHost {
  constructor(
    @InjectRepository(Enrollment)
    private readonly enrollments: Repository<Enrollment>,
  ) {
    super();
  }

  async process(job: Job<{ enrollmentId: string }>): Promise<void> {
    const enrollment = await this.enrollments.findOneBy({
      id: job.data.enrollmentId,
    });
    if (!enrollment || enrollment.erasedAt) return;

    const notifyTo = process.env.ENROLLMENT_NOTIFY_TO?.trim();
    if (!notifyTo) {
      throw new Error("ENROLLMENT_NOTIFY_TO não está definido — aviso de inscrição não enviado.");
    }

    try {
      const emailAddr = enrollment.email.trim().toLowerCase();
      const phoneDisplay = enrollment.phone?.trim() || "—";
      const telHref = enrollmentTelHref(enrollment.phone);
      const mailto = `mailto:${emailAddr}`;
      // «Emails» › Novo pedido de inscrição (sent to the club inbox).
      const email = await renderRequiredEmail("enrollment_received", {
        nome: enrollment.name,
        email: emailAddr,
        email_mailto: isSafeEmailLink(mailto) ? mailto : "",
        telefone: phoneDisplay,
        telefone_tel: telHref,
        mensagem: enrollment.message?.trim() || "—",
        consentimento: enrollment.privacyConsent ? "Sim" : "Não",
        link_inscricoes: `${emailAppBase()}/admin/enrollments`,
      });
      const transport = await createMailTransport();
      await transport.sendMail({
        from: await mailFrom(),
        to: mailRecipient(notifyTo),
        ...(REPLY_TO_EMAIL.test(emailAddr)
          ? { replyTo: mailRecipient(emailAddr, enrollment.name) }
          : {}),
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
      enrollment.status = EnrollmentStatus.SENT;
      await this.enrollments.save(enrollment);
    } catch (error) {
      enrollment.status = EnrollmentStatus.FAILED;
      await this.enrollments.save(enrollment);
      throw error;
    }
  }
}
