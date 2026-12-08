import { describe, expect, it } from "vitest";
import { reminderPreviewCopy, reminderResultMessage } from "./billing-ui";

describe("reminderPreviewCopy", () => {
  it("says there is nothing to send", () => {
    const copy = reminderPreviewCopy({ beforeDue: 0, overdue: 0, skippedAlreadySent: 0, skippedNoEmail: 0 });
    expect(copy.headline).toBe("Não há lembretes por enviar neste momento.");
    expect(copy.details).toEqual([]);
    expect(copy.skipped).toBeNull();
  });

  it("uses the singular for exactly one email", () => {
    const copy = reminderPreviewCopy({ beforeDue: 1, overdue: 0, skippedAlreadySent: 1, skippedNoEmail: 0 });
    expect(copy.headline).toBe("Vai ser enviado 1 email:");
    expect(copy.details).toEqual(["1 lembrete de vencimento próximo"]);
    expect(copy.skipped).toBe("Ficam de fora: 1 cobrança já foi lembrada antes.");
    expect(copy.headline).not.toContain("1 emails");
  });

  it("uses the plural for several", () => {
    const copy = reminderPreviewCopy({ beforeDue: 2, overdue: 3, skippedAlreadySent: 0, skippedNoEmail: 2 });
    expect(copy.headline).toBe("Vão ser enviados 5 emails:");
    expect(copy.details).toEqual([
      "2 lembretes de vencimento próximo",
      "3 avisos de pagamento em atraso",
    ]);
    expect(copy.skipped).toBe("Ficam de fora: 2 cobranças não têm email do atleta nem do encarregado.");
  });
});

describe("reminderResultMessage", () => {
  it("pluralises each count", () => {
    expect(reminderResultMessage({ enqueued: 1, skippedAlreadySent: 0, skippedNoEmail: 0 })).toBe(
      "Lembretes: 1 email posto na fila de envio.",
    );
    expect(reminderResultMessage({ enqueued: 0, skippedAlreadySent: 2, skippedNoEmail: 1 })).toBe(
      "Lembretes: 0 emails postos na fila de envio · 2 já lembrados antes · 1 sem email.",
    );
  });
});
