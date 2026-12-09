import { describe, expect, it } from "vitest";
import {
  HISTORY_TYPE_LABEL,
  MEMBER_HISTORY_LIMIT,
  formatHistoryDateTime,
  historyAmountLabel,
  historyBadgeClass,
  historyTypeLabel,
} from "./member-history";

describe("member history timeline helpers", () => {
  it("formats timestamps in pt-PT, Lisbon time", () => {
    // 10:00 UTC in winter is 10:00 in Lisbon; in summer it is 11:00.
    expect(formatHistoryDateTime("2026-02-05T10:00:00.000Z")).toMatch(/^05\/02\/2026,? 10:00$/);
    expect(formatHistoryDateTime("2026-07-05T10:00:00.000Z")).toMatch(/^05\/07\/2026,? 11:00$/);
    expect(formatHistoryDateTime("not a date")).toBe("—");
  });

  it("shows euro amounts, negative for voided payments, none when absent", () => {
    expect(historyAmountLabel({ type: "PAYMENT", amountCents: 3000 })).toMatch(/30,00\s*€/);
    expect(historyAmountLabel({ type: "PAYMENT_VOIDED", amountCents: 1550 })).toMatch(/−15,50\s*€/);
    expect(historyAmountLabel({ type: "UPDATED" })).toBeNull();
  });

  it("has a pt-PT badge label and a tone for every type", () => {
    for (const type of Object.keys(HISTORY_TYPE_LABEL)) {
      expect(historyTypeLabel(type)).toBe(HISTORY_TYPE_LABEL[type as keyof typeof HISTORY_TYPE_LABEL]);
      expect(historyBadgeClass(type)).toMatch(/border-/);
    }
    expect(historyTypeLabel("SOMETHING_NEW")).toBe("Evento");
    expect(historyBadgeClass("SOMETHING_NEW")).toBe(historyBadgeClass("UPDATED"));
  });

  it("requests the API maximum so the timeline reaches registration", () => {
    expect(MEMBER_HISTORY_LIMIT).toBe(200);
  });
});
