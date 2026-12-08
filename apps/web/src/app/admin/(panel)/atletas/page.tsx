"use client";

import {
  BillingAccessGate,
  useBillingAccess,
} from "@/components/admin/billing-access";
import { MembersGrid } from "@/components/admin/members-grid";

export default function AdminAtletasPage() {
  const access = useBillingAccess({ requirePayments: true });

  return (
    <BillingAccessGate access={access} title="Atletas">
      <MembersGrid
        mode="athlete"
        title="Atletas"
        subtitle="Gestão de atletas, modalidades e mensalidades."
        paymentsEnabled={access.payments}
        membershipEnabled={access.membership}
        emailRemindersEnabled={access.emailReminders}
        plansEnabled={access.modules.plans}
      />
    </BillingAccessGate>
  );
}