"use client";

import {
  BillingAccessGate,
  useBillingAccess,
} from "@/components/admin/billing-access";
import { MembersGrid } from "@/components/admin/members-grid";

export default function AdminSociosPage() {
  const access = useBillingAccess({ requireMembership: true });

  return (
    <BillingAccessGate access={access} title="Sócios">
      <MembersGrid
        mode="member"
        title="Sócios"
        subtitle="Gestão de sócios, quotas e estado de pagamento."
        paymentsEnabled={access.payments}
        membershipEnabled={access.membership}
      />
    </BillingAccessGate>
  );
}