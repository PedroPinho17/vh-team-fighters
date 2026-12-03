import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@vh/database", () => ({
  Enrollment: class Enrollment {},
  EnrollmentStatus: {
    NEW: "NEW",
    SENT: "SENT",
    FAILED: "FAILED",
    HANDLED: "HANDLED",
  },
}));

vi.mock("nodemailer", () => ({
  createTransport: vi.fn(() => ({
    sendMail: vi.fn().mockResolvedValue({}),
  })),
}));

import * as nodemailer from "nodemailer";
import { EnrollmentEmailProcessor } from "./enrollment.processor";

describe("EnrollmentEmailProcessor", () => {
  const enrollments = {
    findOneBy: vi.fn(),
    save: vi.fn(),
  };
  let processor: EnrollmentEmailProcessor;

  beforeEach(() => {
    vi.clearAllMocks();
    processor = new EnrollmentEmailProcessor(enrollments as never);
    process.env.ENROLLMENT_NOTIFY_TO = "coach@example.com";
  });

  it("no-ops when enrollment missing", async () => {
    enrollments.findOneBy.mockResolvedValue(null);
    await processor.process({ data: { enrollmentId: "x" } } as never);
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it("no-ops when enrollment erased", async () => {
    enrollments.findOneBy.mockResolvedValue({
      id: "e1",
      erasedAt: new Date(),
    });
    await processor.process({ data: { enrollmentId: "e1" } } as never);
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  it("marks SENT after successful email", async () => {
    const row = {
      id: "e1",
      erasedAt: null,
      name: "Ana",
      email: "a@example.com",
      phone: null,
      message: null,
      privacyConsent: true,
      status: "NEW",
    };
    enrollments.findOneBy.mockResolvedValue(row);
    enrollments.save.mockResolvedValue({});
    await processor.process({ data: { enrollmentId: "e1" } } as never);
    expect(enrollments.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: "SENT" }),
    );
  });

  it("marks FAILED when sendMail throws", async () => {
    const row = {
      id: "e1",
      erasedAt: null,
      name: "Ana",
      email: "a@example.com",
      phone: null,
      message: null,
      privacyConsent: true,
      status: "NEW",
    };
    enrollments.findOneBy.mockResolvedValue(row);
    enrollments.save.mockResolvedValue({});
    vi.mocked(nodemailer.createTransport).mockReturnValueOnce({
      sendMail: vi.fn().mockRejectedValue(new Error("smtp")),
    } as never);
    await expect(
      processor.process({ data: { enrollmentId: "e1" } } as never),
    ).rejects.toThrow("smtp");
    expect(enrollments.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: "FAILED" }),
    );
  });
});
