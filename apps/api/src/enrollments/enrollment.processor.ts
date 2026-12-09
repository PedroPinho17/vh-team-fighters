import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import { Repository } from "typeorm";
import { Enrollment, EnrollmentStatus } from "@vh/database";
import { renderRequiredEmail } from "../emails/email-registry";
import { emailAppBase } from "../emails/email-urls";
import { createMailTransport, mailFrom } from "../reminders/mail";

export const ENROLLMENT_QUEUE = "enrollment-email";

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
      // «Emails» › Novo pedido de inscrição (sent to the club inbox).
      const email = await renderRequiredEmail("enrollment_received", {
        nome: enrollment.name,
        email: enrollment.email,
        telefone: enrollment.phone ?? "-",
        mensagem: enrollment.message ?? "-",
        consentimento: enrollment.privacyConsent ? "sim" : "não",
        link_inscricoes: `${emailAppBase()}/admin/enrollments`,
      });
      await createMailTransport().sendMail({
        from: mailFrom(),
        to: notifyTo,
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
