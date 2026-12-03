/** What a project's payment panel shows. Built by lib/dal/project-payment.ts. */
export type PaymentEntry = { id: string; date: string; amountMinor: number; currency: string; paid: boolean };
export type PaymentDue = {
  /** what can still be added, in the project's currency; null when nothing can */
  add: { currency: string; remainingMinor: number } | null;
  /** why nothing can be added */
  reason: string | null;
  /** the project's payments, newest first */
  entries: PaymentEntry[];
};
