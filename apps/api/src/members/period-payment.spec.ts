import { describe, expect, it } from "vitest";
import { ChargeStatus } from "@vh/database";
import { chargeStatusFromPaid } from "../billing/billing.utils";
import {
  derivePeriodPaymentStatus,
  matchesPaymentFilter,
  paymentFilterSql,
} from "./period-payment";

describe("zero-euro charges and payment filters", () => {
  it("a charge overridden to 0 is settled, so it is Pagam and not Em falta", () => {
    expect(chargeStatusFromPaid(0, 0)).toBe(ChargeStatus.PAID);
    const status = derivePeriodPaymentStatus({
      total: 1,
      paid: 1,
      pending: 0,
      partial: 0,
      waived: 0,
      overdue: 0,
    });
    expect(status).toBe("PAID");
    expect(matchesPaymentFilter(status, "paid")).toBe(true);
    expect(matchesPaymentFilter(status, "unpaid")).toBe(false);
  });

  it("omits registration debt from Pagam and Em falta when the payments module is off", () => {
    const paid = paymentFilterSql("paid", { includeRegistrationDebt: false });
    const unpaid = paymentFilterSql("unpaid", { includeRegistrationDebt: false });
    expect(paid).not.toMatch(/REGISTRATION/);
    expect(unpaid).not.toMatch(/REGISTRATION/);
    expect(paymentFilterSql("paid")).toMatch(/REGISTRATION/);
    expect(paymentFilterSql("unpaid")).toMatch(/REGISTRATION/);
  });
});
