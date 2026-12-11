import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { Repository } from "typeorm";
import {
  ContactSettings,
  Enrollment,
  EnrollmentStatus,
  SiteSettings,
} from "@vh/database";
import { isSafeEmailLink, resolveEnrollmentNotifyEmail } from "@vh/shared";
import { renderRequiredEmail } from "../emails/email-registry";
import { emailAppBase } from "../emails/email-urls";
import { createMailTransport, mailFrom, mailRecipient } from "../reminders/mail";

export const ENROLLMENT_QUEUE = "enrollment-email";

const REPLY_TO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ENROLLMENT_NOTIFY_MISSING =
  "Nenhum destinatário para avisos de inscrição (defina enrollmentNotifyEmail, ENROLLMENT_NOTIFY_TO ou o email em Contactos).";

/** Build a tel: href the email renderer accepts, or empty when the phone is unusable. */
export function enrollmentTelHref(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  if (!digits) return "";
  const href = digits.startsWith("+") ? `tel:${digits}` : `tel:${digits}`;
  return isSafeEmailLink(href) ? href : "";
}

@Processor(ENROLLMENT_QUEUE)
export class EnrollmentEmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EnrollmentEmailProcessor.name);

  constructor(
    @InjectRepository(Enrollment)
    private readonly enrollments: Repository<Enrollment>,
    @InjectRepository(SiteSettings)
    private readonly settings: Repository<SiteSettings>,
    @InjectRepository(ContactSettings)
    private readonly contacts: Repository<ContactSettings>,
  ) {
    super();
  }

  async process(job: Job<{ enrollmentId: string }>): Promise<void> {
    const enrollment = await this.enrollments.findOneBy({
      id: job.data.enrollmentId,
    });
    if (!enrollment || enrollment.erasedAt) return;

    const [settingsRows, contactRows] = await Promise.all([
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.contacts.find({ order: { createdAt: "ASC" }, take: 1 }),
    ]);
    const notifyTo = resolveEnrollmentNotifyEmail({
      setting: settingsRows[0]?.enrollmentNotifyEmail,
      env: process.env.ENROLLMENT_NOTIFY_TO,
      contactEmail: contactRows[0]?.email,
    });

    if (!notifyTo) {
      this.logger.warn(ENROLLMENT_NOTIFY_MISSING);
      enrollment.status = EnrollmentStatus.FAILED;
      await this.enrollments.save(enrollment);
      return;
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
