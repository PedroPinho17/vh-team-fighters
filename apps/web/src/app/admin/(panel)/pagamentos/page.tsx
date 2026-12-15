"use client";

import { BillingAccessGate } from "@/components/admin/billing-access";
import { ChargesTable } from "./_pagamentos/charges-table";
import {
  EditChargeModal,
  GenerateModal,
  NewChargeModal,
  RemindersModal,
} from "./_pagamentos/charge-modals";
import { EditPaymentModal, PayModal, VoidModal, WaiveModal } from "./_pagamentos/payment-modals";
import { PaymentsFilters } from "./_pagamentos/payments-filters";
import { PaymentsHeader } from "./_pagamentos/payments-header";
import { PaymentsNotifyModals } from "./_pagamentos/payments-notify-modals";
import { usePagamentos } from "./_pagamentos/use-pagamentos";

/** Pagamentos. The state lives in usePagamentos; each part is in ./_pagamentos. */
export default function AdminPagamentosPage() {
  const screen = usePagamentos();
  return (
    <BillingAccessGate access={screen.access} title="Pagamentos">
      <div className="space-y-6">
        <PaymentsHeader screen={screen} />
        <PaymentsFilters screen={screen} />
        <ChargesTable screen={screen} />
      </div>

      <PaymentsNotifyModals screen={screen} />
      <GenerateModal screen={screen} />
      <PayModal screen={screen} />
      <WaiveModal screen={screen} />
      <VoidModal screen={screen} />
      <EditPaymentModal screen={screen} />
      <EditChargeModal screen={screen} />
      <NewChargeModal screen={screen} />
      <RemindersModal screen={screen} />
    </BillingAccessGate>
  );
}
