import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Job } from "bullmq";
import * as nodemailer from "nodemailer";
import { Repository } from "typeorm";
import { Enrollment, EnrollmentStatus } from "@vh/database";

export const ENROLLMENT_QUEUE = "enrollment-email";

function smtpSecure(port: number): boolean {
  const raw = process.env.SMTP_SECURE?.trim().toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return port === 465;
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

    const port = Number(process.env.SMTP_PORT ?? 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? "127.0.0.1",
      port,
      secure: smtpSecure(port),
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
    });

    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM ?? "noreply@vhteamfighters.local",
        to: notifyTo,
        subject: `Nova inscrição: ${enrollment.name}`,
        text: [
          `Nome: ${enrollment.name}`,
          `Email: ${enrollment.email}`,
          `Telefone: ${enrollment.phone ?? "-"}`,
          `Mensagem: ${enrollment.message ?? "-"}`,
          `Consentimento privacidade: ${enrollment.privacyConsent ? "sim" : "não"}`,
        ].join("\n"),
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
