/** Project details shared by the server and the browser (no database access here). */

export const PROJECT_STATUSES = ["ongoing", "completed", "handed_over"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { ongoing: "Ongoing", completed: "Completed", handed_over: "Handed over" };
export const PROJECT_STATUS_TONE: Record<ProjectStatus, "amber" | "green" | "neutral"> = { ongoing: "amber", completed: "green", handed_over: "neutral" };

/** The lists a person can add their own entries to and keep for next time. */
export const OPTION_KINDS = ["stream_label", "kind_label", "client_name", "lead_name"] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];
export const OPTION_KIND_LABEL: Record<OptionKind, string> = { stream_label: "Custom streams", kind_label: "Custom kinds of work", client_name: "Clients", lead_name: "People who lead" };

/** The currencies a project price can be in. */
export const PRICE_CURRENCIES = ["USD", "AUD", "PKR", "GBP"] as const;
export const PRICE_CURRENCY_LABEL: Record<string, string> = { USD: "USD (US dollar)", AUD: "AUD (Australian dollar)", PKR: "PKR (Pakistani rupee)", GBP: "GBP (British pound)" };

/** Taxes and fees on a project price, in the price currency. */
export const PROJECT_FEES = [
  { key: "feePlatform", column: "feePlatformMinor", label: "Platform fee" },
  { key: "feeWithdrawal", column: "feeWithdrawalMinor", label: "Withdrawal tax" },
  { key: "feeVat", column: "feeVatMinor", label: "VAT or transfer charge" },
  { key: "feeOther", column: "feeOtherMinor", label: "Other fee" },
] as const;
export type ProjectFeeKey = (typeof PROJECT_FEES)[number]["key"];

export type SavedOption = { id: string; value: string };

/** The form fields every project form shares. All strings, exactly as typed. */
export type ProjectInfoInput = {
  clientName?: string;
  websiteUrl?: string;
  workNotes?: string;
  status?: string;
  price?: string;
  priceCurrency?: string;
  receivedOn?: string;
  dueOn?: string;
  feePlatform?: string;
  feeWithdrawal?: string;
  feeVat?: string;
  feeOther?: string;
  streamLabel?: string;
  kindLabel?: string;
  leadName?: string | null;
};

/** What a project card needs to show the extra details. */
export type ProjectInfo = {
  clientName: string | null;
  websiteUrl: string | null;
  workNotes: string | null;
  status: ProjectStatus;
  priceMinor: number | null;
  priceCurrency: string | null;
  priceFxRateToBase: string | null;
  receivedOn: string | null;
  dueOn: string | null;
  feePlatformMinor: number | null;
  feeWithdrawalMinor: number | null;
  feeVatMinor: number | null;
  feeOtherMinor: number | null;
  streamLabel: string | null;
  kindLabel: string | null;
  leadName: string | null;
};
