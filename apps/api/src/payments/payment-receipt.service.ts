import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import {
  Charge,
  ChargeKind,
  ChargeStatus,
  Payment,
  SiteHome,
  SiteSettings,
} from "@vh/database";
import { remainingCents } from "../billing/billing.utils";
import { MediaService } from "../media/media.service";
import { ModulesService } from "../modules/modules.service";
import {
  buildPaymentReceiptPdf,
  chargeDescription,
  type PaymentReceiptFile,
  type PaymentReceiptInput,
} from "./payment-receipt-pdf";

export const RECEIPTS_MODULE_OFF =
  "Os comprovativos de pagamento em PDF estão desativados. Ativa o módulo em Módulos.";
export const RECEIPT_NO_PAYMENT =
  "Só é possível emitir comprovativo quando existe valor pago nesta cobrança.";

@Injectable()
export class PaymentReceiptService {
  private readonly logger = new Logger(PaymentReceiptService.name);

  constructor(
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(SiteSettings) private readonly settings: Repository<SiteSettings>,
    @InjectRepository(SiteHome) private readonly homes: Repository<SiteHome>,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Optional() @Inject(MediaService) private readonly media?: MediaService,
  ) {}

  async isEnabled(): Promise<boolean> {
    return this.modules.isEnabled("payment_receipts");
  }

  /** Admin download for a charge that already has payments. */
  async buildForCharge(chargeId: string): Promise<PaymentReceiptFile> {
    if (!(await this.isEnabled())) {
      throw new ForbiddenException(RECEIPTS_MODULE_OFF);
    }
    const charge = await this.charges.findOne({
      where: { id: chargeId },
      relations: { member: true, plan: true },
    });
    if (!charge?.member) throw new NotFoundException("Cobrança não encontrada.");

    const payments = await this.payments.find({
      where: { chargeId },
      order: { paidAt: "DESC" },
    });
    const paidCents = payments.reduce((s, p) => s + p.amountCents, 0);
    if (paidCents <= 0) {
      throw new BadRequestException(RECEIPT_NO_PAYMENT);
    }
    const latest = payments[0]!;
    const remaining = remainingCents(charge.amountCents, paidCents);
    return this.render({
      referenceSourceId: charge.id,
      paidAt: latest.paidAt,
      method: latest.method,
      reference: latest.reference,
      notes: latest.notes,
      amountPaidCents: paidCents,
      chargeAmountCents: charge.amountCents,
      remainingCents: remaining,
      athlete: {
        fullName: charge.member.fullName,
        memberNumber: charge.member.memberNumber,
        email: charge.member.email || charge.member.guardianEmail,
      },
      lines: [
        {
          description: chargeDescription(charge.kind, charge.period, charge.plan?.name),
          period: charge.period,
          amountCents: paidCents,
        },
      ],
      club: await this.loadClub(),
    });
  }

  /** Single payment confirmation (email attachment). */
  async buildForPayment(paymentId: string): Promise<PaymentReceiptFile | null> {
    if (!(await this.isEnabled())) return null;
    const payment = await this.payments.findOne({
      where: { id: paymentId },
      relations: { charge: { member: true, plan: true } },
    });
    const member = payment?.charge?.member;
    if (!payment?.charge || !member) return null;
    const charge = payment.charge;
    const paidCents = await this.paidTotal(charge.id);
    const remaining = remainingCents(charge.amountCents, paidCents);
    return this.render({
      referenceSourceId: payment.id,
      paidAt: payment.paidAt,
      method: payment.method,
      reference: payment.reference,
      notes: payment.notes,
      amountPaidCents: payment.amountCents,
      chargeAmountCents: charge.amountCents,
      remainingCents: remaining,
      athlete: {
        fullName: member.fullName,
        memberNumber: member.memberNumber,
        email: member.email || member.guardianEmail,
      },
      lines: [
        {
          description: chargeDescription(charge.kind, charge.period, charge.plan?.name),
          period: charge.period,
          amountCents: payment.amountCents,
        },
      ],
      club: await this.loadClub(),
    });
  }

  /** Grouped inscrição + mensalidade confirmation (one PDF, several lines). */
  async buildForGroupedPayments(paymentIds: string[]): Promise<PaymentReceiptFile | null> {
    if (!(await this.isEnabled()) || paymentIds.length === 0) return null;
    const payments = await this.payments.find({
      where: { id: In(paymentIds) },
      relations: { charge: { member: true, plan: true } },
      order: { paidAt: "ASC" },
    });
    if (!payments.length) return null;
    const first = payments[0]!;
    const member = first.charge?.member;
    if (!member) return null;

    const amountPaidCents = payments.reduce((s, p) => s + p.amountCents, 0);
    const chargeAmountCents = payments.reduce((s, p) => s + (p.charge?.amountCents ?? 0), 0);
    let remaining = 0;
    const open = await this.charges.find({
      where: {
        memberId: member.id,
        status: In([ChargeStatus.PENDING, ChargeStatus.PARTIAL]),
      },
    });
    for (const c of open) {
      remaining += remainingCents(c.amountCents, await this.paidTotal(c.id));
    }

    return this.render({
      referenceSourceId: first.id,
      paidAt: first.paidAt,
      method: first.method,
      reference: first.reference,
      notes: first.notes,
      amountPaidCents,
      chargeAmountCents,
      remainingCents: remaining,
      athlete: {
        fullName: member.fullName,
        memberNumber: member.memberNumber,
        email: member.email || member.guardianEmail,
      },
      lines: payments.map((p) => ({
        description: chargeDescription(
          p.charge?.kind ?? ChargeKind.MONTHLY,
          p.charge?.period ?? "",
          p.charge?.plan?.name,
        ),
        period: p.charge?.period ?? null,
        amountCents: p.amountCents,
      })),
      club: await this.loadClub(),
    });
  }

  /**
   * Best-effort PDF for the email worker: never throws to the caller.
   * Returns null when the module is off or generation fails.
   */
  async tryBuildAttachment(opts: {
    paymentId?: string | null;
    paymentIds?: string[] | null;
    grouped?: boolean;
  }): Promise<PaymentReceiptFile | null> {
    try {
      if (!(await this.isEnabled())) return null;
      if (opts.grouped && opts.paymentIds && opts.paymentIds.length > 1) {
        return await this.buildForGroupedPayments(opts.paymentIds);
      }
      if (opts.paymentId) return await this.buildForPayment(opts.paymentId);
      return null;
    } catch (error) {
      this.logger.warn(
        `Não foi possível gerar o comprovativo PDF: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  private async render(input: PaymentReceiptInput): Promise<PaymentReceiptFile> {
    return buildPaymentReceiptPdf(input);
  }

  private async loadClub() {
    const [settings] = await this.settings.find({ take: 1 });
    const [home] = await this.homes.find({ take: 1 });
    let logo: Buffer | null = null;
    const key = home?.logoKey?.trim();
    if (key && this.media) {
      logo = await this.media.tryGetObjectBuffer(key);
    }
    return {
      name: settings?.clubName?.trim() || "VH Team Fighters",
      address: settings?.associationAddress ?? null,
      whatsapp: settings?.associationWhatsapp ?? null,
      instagram: settings?.associationInstagram ?? null,
      logo,
    };
  }

  private async paidTotal(chargeId: string): Promise<number> {
    const raw = await this.payments
      .createQueryBuilder("p")
      .select("COALESCE(SUM(p.amountCents), 0)", "sum")
      .where("p.chargeId = :chargeId", { chargeId })
      .getRawOne<{ sum: string }>();
    return Number(raw?.sum ?? 0);
  }
}

/** Nodemailer attachment shape for the receipt PDF. */
export function receiptMailAttachment(file: PaymentReceiptFile) {
  return {
    filename: file.filename,
    content: file.buffer,
    contentType: "application/pdf",
  };
}
