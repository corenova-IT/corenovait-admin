/** Project details shared by the server and the browser (no database access here). */

export const PROJECT_STATUSES = ["ongoing", "completed", "handed_over"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { ongoing: "Ongoing", completed: "Completed", handed_over: "Handed over" };
export const PROJECT_STATUS_TONE: Record<ProjectStatus, "amber" | "green" | "neutral"> = { ongoing: "amber", completed: "green", handed_over: "neutral" };

/** The lists a person can add their own entries to and keep for next time. */
export const OPTION_KINDS = ["stream_label", "kind_label", "client_name", "lead_name"] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];
export const OPTION_KIND_LABEL: Record<OptionKind, string> = { stream_label: "Custom streams", kind_label: "Custom kinds of work", client_name: "Clients", lead_name: "People who lead" };

export type SavedOption = { id: string; value: string };

/** The form fields every project form shares. All strings, exactly as typed. */
export type ProjectInfoInput = {
  clientName?: string;
  websiteUrl?: string;
  workNotes?: string;
  status?: string;
  price?: string;
  priceCurrency?: string;
  priceFxRate?: string;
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
  streamLabel: string | null;
  kindLabel: string | null;
  leadName: string | null;
};
