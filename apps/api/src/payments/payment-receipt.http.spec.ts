import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { PaymentsController } from "./payments.controller";
import { PaymentReceiptService } from "./payment-receipt.service";
import { PaymentsService } from "./payments.service";

describe("GET /api/admin/payments/charges/:id/receipt.pdf", () => {
  let app: INestApplication;
  const payments = {
    list: vi.fn(),
    updatePayment: vi.fn(),
    voidPayment: vi.fn(),
  };
  const receipts = {
    buildForCharge: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [
        { provide: PaymentsService, useValue: payments },
        { provide: PaymentReceiptService, useValue: receipts },
      ],
    })
      .overrideGuard(AdminGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(ModuleFlagGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns PDF headers and bytes for a paid charge", async () => {
    receipts.buildForCharge.mockResolvedValue({
      buffer: Buffer.from("%PDF-1.4 receipt"),
      reference: "COMP-2026-ABCDEF",
      filename: "comprovativo-COMP-2026-ABCDEF.pdf",
    });
    const res = await request(app.getHttpServer())
      .get("/api/admin/payments/charges/c1/receipt.pdf")
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on("data", (c: Buffer) => chunks.push(c));
        r.on("end", () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers["content-type"]).toMatch(/application\/pdf/);
    expect(res.headers["content-disposition"]).toContain(
      'attachment; filename="comprovativo-COMP-2026-ABCDEF.pdf"',
    );
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(Buffer.isBuffer(res.body) ? res.body.toString("utf8") : String(res.body)).toContain("%PDF");
    expect(receipts.buildForCharge).toHaveBeenCalledWith("c1");
  });

  it("propagates 403 when the module is disabled", async () => {
    const { ForbiddenException } = await import("@nestjs/common");
    receipts.buildForCharge.mockRejectedValue(
      new ForbiddenException("Os comprovativos de pagamento em PDF estão desativados."),
    );
    const res = await request(app.getHttpServer())
      .get("/api/admin/payments/charges/c1/receipt.pdf")
      .expect(403);
    expect(JSON.stringify(res.body)).toMatch(/desativados/i);
  });

  it("propagates 400 when the charge has no paid amount", async () => {
    const { BadRequestException } = await import("@nestjs/common");
    receipts.buildForCharge.mockRejectedValue(
      new BadRequestException("Só é possível emitir comprovativo quando existe valor pago"),
    );
    await request(app.getHttpServer()).get("/api/admin/payments/charges/c1/receipt.pdf").expect(400);
  });
});
