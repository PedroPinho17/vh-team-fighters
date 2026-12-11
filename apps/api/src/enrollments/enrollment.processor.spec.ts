import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMail } = vi.hoisted(() => ({
  sendMail: vi.fn(),
}));

vi.mock("nodemailer", () => ({
  createTransport: vi.fn(() => ({ sendMail })),
}));

vi.mock("@vh/database", () => ({
  Enrollment: class Enrollment {},
  EnrollmentStatus: {
    NEW: "NEW",
    SENT: "SENT",
    FAILED: "FAILED",
    HANDLED: "HANDLED",
  },
}));

import { EnrollmentEmailProcessor, enrollmentTelHref } from "./enrollment.processor";

function enrollmentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "e1",
    erasedAt: null,
    name: "Ana",
    email: "a@example.com",
    phone: "910",
    message: "Hi",
    privacyConsent: true,
    status: "NEW",
    ...overrides,
  };
}

describe("enrollmentTelHref", () => {
  it("builds a safe tel: link and rejects empty values", () => {
    expect(enrollmentTelHref("912 345 678")).toBe("tel:912345678");
    expect(enrollmentTelHref("+351 912 345 678")).toBe("tel:+351912345678");
    expect(enrollmentTelHref("")).toBe("");
    expect(enrollmentTelHref(null)).toBe("");
  });
});

describe("EnrollmentEmailProcessor", () => {
  const enrollments = {
    findOneBy: vi.fn(),
    save: vi.fn(),
  };
  /** Status value at the moment of each save() call (not the later-mutated object). */
  let savedStatuses: string[];
  let processor: EnrollmentEmailProcessor;

  beforeEach(() => {
    vi.clearAllMocks();
    savedStatuses = [];
    enrollments.save.mockImplementation(async (entity: { status: string }) => {
      savedStatuses.push(entity.status);
      return entity;
    });
    processor = new EnrollmentEmailProcessor(enrollments as never);
    process.env.ENROLLMENT_NOTIFY_TO = "notify@cliente.pt";
    process.env.SMTP_HOST = "smtp.example.com";
  });

  it("returns early when enrollment is missing", async () => {
    enrollments.findOneBy.mockResolvedValue(null);
    await processor.process({ data: { enrollmentId: "e1" } } as never);
    expect(enrollments.findOneBy).toHaveBeenCalledWith({ id: "e1" });
    expect(sendMail).not.toHaveBeenCalled();
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it("returns early when enrollment was erased (RGPD)", async () => {
    enrollments.findOneBy.mockResolvedValue(enrollmentRow({ erasedAt: new Date() }));
    await processor.process({ data: { enrollmentId: "e1" } } as never);
    expect(sendMail).not.toHaveBeenCalled();
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it("throws when ENROLLMENT_NOTIFY_TO is empty", async () => {
    enrollments.findOneBy.mockResolvedValue(enrollmentRow());
    process.env.ENROLLMENT_NOTIFY_TO = "  ";
    await expect(
      processor.process({ data: { enrollmentId: "e1" } } as never),
    ).rejects.toThrow(/ENROLLMENT_NOTIFY_TO/);
    expect(sendMail).not.toHaveBeenCalled();
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it("sends mail and marks SENT on success", async () => {
    const row = enrollmentRow();
    enrollments.findOneBy.mockResolvedValue(row);
    let statusWhenSending: string | undefined;
    sendMail.mockImplementation(async () => {
      statusWhenSending = row.status as string;
      return {};
    });
    await processor.process({ data: { enrollmentId: "e1" } } as never);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "notify@cliente.pt",
        subject: "Nova inscrição: Ana",
        replyTo: { name: "Ana", address: "a@example.com" },
      }),
    );
    expect(statusWhenSending).toBe("NEW");
    expect(savedStatuses).toEqual(["SENT"]);
    const sent = sendMail.mock.calls[0][0] as { html: string; text: string };
    // «Emails» › Novo pedido de inscrição: table of facts + reply-to the applicant.
    expect(sent.text).toContain("Recebemos um novo pedido de inscrição no site.");
    expect(sent.text).toContain("Consentimento de privacidade:");
    expect(sent.text).toContain("Sim");
    expect(sent.text).toMatch(/Ver inscrições: https?:\/\/\S+\/admin\/enrollments/);
    expect(sent.html).toContain('<table role="presentation"');
    expect(sent.html).toContain('href="mailto:a@example.com"');
    expect(sent.html).toContain('href="tel:910"');
    expect(sent.html).toContain(">Sim</td>");
    expect(sent.html).not.toContain(">sim</td>");
    expect(sent.html).not.toContain("localhost");
  });

  it("marks FAILED when sendMail throws and rethrows for BullMQ retry", async () => {
    const row = enrollmentRow({ privacyConsent: false });
    enrollments.findOneBy.mockResolvedValue(row);
    sendMail.mockRejectedValue(new Error("smtp down"));
    await expect(
      processor.process({ data: { enrollmentId: "e1" } } as never),
    ).rejects.toThrow("smtp down");
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(savedStatuses).toEqual(["FAILED"]);
  });
});
