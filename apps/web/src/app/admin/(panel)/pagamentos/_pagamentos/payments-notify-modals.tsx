"use client";

import { toastSuccess } from "@/lib/admin-dialog";
import { chargeNotificationContext } from "@/lib/billing-ui";
import { SendNotificationModal } from "@/components/admin/send-notification-modal";
import type { PagamentosState } from "./use-pagamentos";

/** «Enviar notificação»: from the header, or from one row. */
export function PaymentsNotifyModals({ screen }: { screen: PagamentosState }) {
  const {
    period,
    load,
    access,
    notifyOpen,
    setNotifyOpen,
    notifyCharge,
    setNotifyCharge,
    setHistoryKey,
  } = screen;
  return (
    <>
      {notifyOpen && (
        <SendNotificationModal
          emailAvailable={access.emailReminders}
          defaultPeriod={period.trim().length === 7 ? period.trim() : ""}
          onClose={() => setNotifyOpen(false)}
          onCreated={() => setHistoryKey((k) => k + 1)}
        />
      )}

      {notifyCharge?.member && (
        <SendNotificationModal
          key={notifyCharge.id}
          emailAvailable={access.emailReminders}
          preselected={[{ id: notifyCharge.member.id, fullName: notifyCharge.member.fullName }]}
          initialTemplateKey="payment_reminder"
          contacts={{
            hasEmail: Boolean(notifyCharge.member.hasEmail),
            hasPhone: Boolean(notifyCharge.member.hasPhone),
          }}
          charge={chargeNotificationContext(notifyCharge)}
          onClose={() => setNotifyCharge(null)}
          onCreated={() => {
            void toastSuccess(`Notificação criada para ${notifyCharge.member?.fullName ?? "o atleta"}.`, {
              link: false,
            });
            setHistoryKey((k) => k + 1);
            void load().catch(() => undefined);
          }}
        />
      )}
    </>
  );
}
