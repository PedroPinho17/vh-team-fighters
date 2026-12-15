"use client";

import { BillingAccessGate } from "@/components/admin/billing-access";
import { BillingRulesForm, NoticesForm, RegistrationForm } from "./_definicoes-pagamentos/billing-forms";
import { GroupModal } from "./_definicoes-pagamentos/group-modal";
import { ModalitiesSection } from "./_definicoes-pagamentos/modalities-section";
import { PriceGroupsSection } from "./_definicoes-pagamentos/price-groups-section";
import { SettingsHeader } from "./_definicoes-pagamentos/settings-header";
import { useDefinicoesPagamentos } from "./_definicoes-pagamentos/use-definicoes-pagamentos";

/** Definições › Pagamentos. The state lives in useDefinicoesPagamentos; each part is in ./_definicoes-pagamentos. */
export default function AdminDefinicoesPagamentosPage() {
  const screen = useDefinicoesPagamentos();

  return (
    <BillingAccessGate access={screen.access} title="Pagamentos">
      <div className="mx-auto max-w-4xl space-y-8">
        <SettingsHeader screen={screen} />

        <RegistrationForm screen={screen} />

        <BillingRulesForm screen={screen} />

        <NoticesForm screen={screen} />

        <PriceGroupsSection screen={screen} />

        <GroupModal screen={screen} />

        <ModalitiesSection screen={screen} />
      </div>
    </BillingAccessGate>
  );
}
