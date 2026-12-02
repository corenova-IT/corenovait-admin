import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, schema, type Tx } from "@/lib/db";
import { OPTION_KINDS, PROJECT_STATUSES, type OptionKind, type ProjectInfoInput, type ProjectStatus, type SavedOption } from "@/lib/project-info";
import { parseMoneyToMinor, parseRate } from "@/lib/money";
import { rateToDecimal, toSafeNumber } from "./internal";
import { actorRef, writeAudit } from "./audit";
import { RuleError, type Actor } from "./guard";

/**
 * The extra details on a project (client, website, what was done, status, price, typed-in names) and the
 * "add your own" lists. Used by the Partner's project code and the Owner's project code, so both check the
 * same things. Saved options are private to the person who added them.
 */
const { savedOptions, settings } = schema;

const clean = (v: string | null | undefined, max: number, what: string): string | null => {
  const t = (v ?? "").trim().replace(/\s+/g, " ");
  if (!t) return null;
  if (t.length > max) throw new RuleError(`${what} must be ${max} characters or fewer.`);
  return t;
};

/** A website address: http or https only. "example.com" becomes "https://example.com". */
function cleanUrl(v: string | undefined): string | null {
  const t = (v ?? "").trim();
  if (!t) return null;
  if (t.length > 300) throw new RuleError("The website link must be 300 characters or fewer.");
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new RuleError("Enter the website link like https://example.com.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new RuleError("The website link must start with http:// or https://.");
  if (!u.hostname.includes(".")) throw new RuleError("Enter the website link like https://example.com.");
  return u.toString();
}

export type InfoValues = {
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

/** Checks the shared fields and returns the columns to write. Throws a plain-words RuleError if something is wrong. */
export async function infoValues(tx: Tx | ReturnType<typeof getDb>, input: ProjectInfoInput): Promise<InfoValues> {
  const status = (input.status || "ongoing") as ProjectStatus;
  if (!PROJECT_STATUSES.includes(status)) throw new RuleError("Choose Ongoing, Completed or Handed over.");
  const notes = (input.workNotes ?? "").trim();
  if (notes.length > 10_000) throw new RuleError("Keep the description under 10,000 characters.");

  let priceMinor: number | null = null;
  let priceCurrency: string | null = null;
  let priceFxRateToBase: string | null = null;
  const priceText = (input.price ?? "").trim();
  if (priceText) {
    const base = (await tx.select({ c: settings.baseCurrency }).from(settings).where(eq(settings.id, 1)))[0]?.c ?? "AUD";
    const currency = (input.priceCurrency || base).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new RuleError("Use a 3-letter currency code like AUD, USD or GBP.");
    const rateText = (input.priceFxRate ?? "").trim();
    // the mistake that makes money wrong: a different currency left at a rate of 1
    if (currency !== base && (!rateText || Number(rateText) === 1)) throw new RuleError(`Enter the exchange rate from ${currency} to ${base} for the price.`);
    let minor: number;
    try {
      minor = toSafeNumber(parseMoneyToMinor(priceText));
      priceFxRateToBase = rateToDecimal(parseRate(rateText || "1"));
    } catch (e) {
      throw new RuleError(e instanceof Error ? e.message : "Check the price and the rate.");
    }
    priceMinor = minor;
    if (minor <= 0) throw new RuleError("Enter a price above zero, or leave it empty.");
    priceCurrency = currency;
  }

  return {
    clientName: clean(input.clientName, 200, "The client name"),
    websiteUrl: cleanUrl(input.websiteUrl),
    workNotes: notes || null,
    status,
    priceMinor,
    priceCurrency,
    priceFxRateToBase,
    streamLabel: clean(input.streamLabel, 120, "The stream name"),
    kindLabel: clean(input.kindLabel, 120, "The kind of work"),
    leadName: clean(input.leadName, 120, "The lead's name"),
  };
}

/** Which typed-in values on a project should be remembered for next time. */
export function toRemember(v: Pick<InfoValues, "clientName" | "streamLabel" | "kindLabel" | "leadName">): Array<{ kind: OptionKind; value: string }> {
  const out: Array<{ kind: OptionKind; value: string }> = [];
  if (v.clientName) out.push({ kind: "client_name", value: v.clientName });
  if (v.streamLabel) out.push({ kind: "stream_label", value: v.streamLabel });
  if (v.kindLabel) out.push({ kind: "kind_label", value: v.kindLabel });
  if (v.leadName) out.push({ kind: "lead_name", value: v.leadName });
  return out;
}

/** Saves typed-in values for this person (or brings a removed one back). Same value twice is one row. */
export async function rememberOptions(tx: Tx, actor: Actor, items: Array<{ kind: OptionKind; value: string }>) {
  for (const it of items) {
    await tx
      .insert(savedOptions)
      .values({ userId: actor.userId, kind: it.kind, value: it.value })
      .onDuplicateKeyUpdate({ set: { archivedAt: null } });
  }
}

/** This person's saved options for one list (never anyone else's). */
export async function myOptions(actor: Actor, kind: OptionKind): Promise<SavedOption[]> {
  if (!OPTION_KINDS.includes(kind)) throw new RuleError("That list doesn't exist.");
  const rows = await getDb()
    .select({ id: savedOptions.id, value: savedOptions.value })
    .from(savedOptions)
    .where(and(eq(savedOptions.userId, actor.userId), eq(savedOptions.kind, kind), isNull(savedOptions.archivedAt)))
    .orderBy(asc(savedOptions.value));
  return rows;
}

/** All four lists at once, for a form. */
export async function myAllOptions(actor: Actor): Promise<Record<OptionKind, SavedOption[]>> {
  const rows = await getDb()
    .select({ id: savedOptions.id, kind: savedOptions.kind, value: savedOptions.value })
    .from(savedOptions)
    .where(and(eq(savedOptions.userId, actor.userId), isNull(savedOptions.archivedAt)))
    .orderBy(asc(savedOptions.value));
  const out: Record<OptionKind, SavedOption[]> = { stream_label: [], kind_label: [], client_name: [], lead_name: [] };
  for (const r of rows) if (OPTION_KINDS.includes(r.kind as OptionKind)) out[r.kind as OptionKind].push({ id: r.id, value: r.value });
  return out;
}

/** Adds one option to a list directly (without saving a project). */
export async function addMyOption(actor: Actor, kind: OptionKind, rawValue: string) {
  if (!OPTION_KINDS.includes(kind)) throw new RuleError("That list doesn't exist.");
  const value = clean(rawValue, 200, "The name");
  if (!value) throw new RuleError("Type a name first.");
  await getDb().transaction((tx) => rememberOptions(tx, actor, [{ kind, value }]));
}

/** Removing an option only hides it from this person's list. Projects that used it keep the value. */
export async function archiveMyOption(actor: Actor, id: string) {
  await getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(savedOptions).where(and(eq(savedOptions.id, id), eq(savedOptions.userId, actor.userId))).for("update");
    if (!row) throw new RuleError("That option no longer exists.");
    if (row.archivedAt) return;
    await tx.update(savedOptions).set({ archivedAt: new Date() }).where(eq(savedOptions.id, id));
    await writeAudit(tx, actorRef(actor), { action: "archive", entity: "saved_options", entityId: id, summary: `Removed a saved option: ${row.value}`, before: { kind: row.kind, value: row.value } });
  });
}
