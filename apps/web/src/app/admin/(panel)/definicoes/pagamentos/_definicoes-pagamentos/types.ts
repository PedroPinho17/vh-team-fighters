
export type BillingSettings = {
  id: string;
  registrationFeeCents: number;
  chargeRegistrationOnReactivate: boolean;
  prorateFirstMonth: boolean;
  /** Name of the club WhatsApp group, shown when sending a group notice. */
  whatsappGroupName?: string | null;
  monthlyDueDay: number;
  monthlyGenerateDay: number;
  graceDaysBeforeOverdue: number;
  daysBeforeDueReminder: number;
  daysAfterOverdueReminder: number;
  /** «Hora de envio automático» (HH:MM, Europe/Lisbon). Older APIs omit it: 09:00. */
  reminderSendTime?: string;
  paymentInstructions?: string | null;
  updatedAt: string;
};

export type PriceGroup = {
  id: string;
  name: string;
  monthlyPriceCents: number;
  addOnPriceCents: number | null;
  sortOrder: number;
  active: boolean;
  amountPendingConfirmation: boolean;
};

export type AdminModality = {
  id: string;
  name: string;
  slug: string;
  priceGroupId?: string | null;
};

export type PriceGroupForm = {
  name: string;
  monthlyEuros: string;
  addOnEuros: string;
  sortOrder: string;
  active: boolean;
  amountPendingConfirmation: boolean;
};

/** Fields one form of this page changes in PUT /api/admin/billing-settings. */
export type BillingPatch = Partial<{
  registrationFeeCents: number;
  prorateFirstMonth: boolean;
  whatsappGroupName: string | null;
  monthlyDueDay: number;
  monthlyGenerateDay: number;
  graceDaysBeforeOverdue: number;
  daysBeforeDueReminder: number;
  daysAfterOverdueReminder: number;
  reminderSendTime: string;
  paymentInstructions: string | null;
}>;
