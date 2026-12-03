import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { minorToInput, parseMoneyToMinor, rateToInput } from "@/lib/money";
import type { PaymentDue } from "@/lib/project-payments";
import { companyRates } from "./exchange-rates";
import { createIncome, updateIncome, type IncomeInput } from "./finance";
import { RuleError, requireOwner, requirePerm, type Actor } from "./guard";
import { setDeductions, type DeductionInput } from "./income-deductions";
import { toSafeNumber } from "./internal";
import { createMyIncome, updateMyIncome } from "./partner-income";
import { companyToday } from "./payments";
import { NotFound, moneyRowsWhere, notHiddenFrom, partnerScope, streamRowsWhere } from "./scope";

/**
 * A project's money, marked PAID or DUE. Both are ordinary income entries on the project: paid ones are what every
 * total, graph and calendar counts, due (pending) ones show as still to come, and each can be switched to the other.
 * A project's price and status alone count for nothing.
 *
 * The entry is written by the ordinary income functions, so their rules still apply (a partner can't record on a
 * project with revenue shares; shares are copied onto the entry for the Owner; everything is audited). The currency
 * and rate come from the project and the company rate; the project's taxes and fees go onto the entry in proportion
 * to the amount received.
 */
const { projects, incomeEntries } = schema;

type Project = typeof projects.$inferSelect;

/** A partner only ever works with their own streams and countries; anyone else here has to be the Owner. */
const isPartner = (actor: Actor) => actor.presetId === "stream_partner";

async function visibleTo(actor: Actor, ids: string[]) {
  const db = getDb();
  if (isPartner(actor)) {
    requirePerm(actor, "stream_partner", "view");
    partnerScope(actor);
  } else requireOwner(actor);
  if (!ids.length) return { rows: [] as Project[], entries: [] as Array<typeof incomeEntries.$inferSelect> };
  const rows = await db
    .select()
    .from(projects)
    .where(and(inArray(projects.id, ids), isPartner(actor) ? and(streamRowsWhere(actor, { streamId: projects.streamId }), notHiddenFrom(db, actor, projects.id)) : undefined));
  const entries = await db
    .select()
    .from(incomeEntries)
    .where(and(inArray(incomeEntries.projectId, ids), isPartner(actor) ? moneyRowsWhere(actor, { streamId: incomeEntries.streamId, countryCode: incomeEntries.countryCode }) : undefined));
  return { rows, entries };
}

function dueFor(p: Project, all: Array<typeof incomeEntries.$inferSelect>, rates: Record<string, string>): PaymentDue {
  const mine = all.filter((e) => e.projectId === p.id).sort((x, y) => y.entryDate.localeCompare(x.entryDate));
  const entries = mine.map((e) => ({ id: e.id, date: e.entryDate, amountMinor: e.amountMinor, currency: e.currency, paid: e.status === "paid" }));
  const no = (reason: string) => ({ add: null, reason, entries });
  if (p.priceMinor === null || !p.priceCurrency) return no("Set a price on the project to record a payment.");
  const rate = Number(rates[p.priceCurrency] ?? 0);
  if (!rate) return no(`An admin has to set the ${p.priceCurrency} exchange rate in Settings first.`);
  // paid AND due entries both use up the price, so nothing is counted twice
  const recorded = mine.reduce((a, e) => a + (e.currency === p.priceCurrency ? e.amountMinor : Math.round(Number(e.amountBaseMinor) / rate)), 0);
  const remaining = p.priceMinor - recorded;
  if (remaining <= 0) return no(entries.some((e) => !e.paid) ? "The whole price is recorded. Mark what is due as paid when it arrives." : "Paid in full.");
  return { add: { currency: p.priceCurrency, remainingMinor: remaining }, reason: null, entries };
}

/** What the payment panels need: each project's payments and what is not recorded yet, the countries to pick from, and today. */
export async function paymentChoices(actor: Actor, ids: string[]) {
  const { rows, entries } = await visibleTo(actor, ids);
  const db = getDb();
  const [rates, today, all] = await Promise.all([companyRates(db), companyToday(db), db.select({ code: schema.countries.code, name: schema.countries.name }).from(schema.countries).orderBy(asc(schema.countries.sort))]);
  const mine = isPartner(actor) ? partnerScope(actor).countryCodes : null;
  return {
    due: Object.fromEntries(rows.map((p) => [p.id, dueFor(p, entries, rates)])) as Record<string, PaymentDue>,
    countries: mine ? all.filter((c) => mine.includes(c.code)) : all,
    today,
  };
}

/** The project's taxes and fees, scaled to the part of the price being received (rounded down). */
function feesFor(p: Project, amountMinor: number): DeductionInput[] {
  const price = p.priceMinor!;
  const list = [
    { kind: "platform" as const, label: "", fee: p.feePlatformMinor },
    { kind: "withdrawal" as const, label: "", fee: p.feeWithdrawalMinor },
    { kind: "vat_transfer" as const, label: "", fee: p.feeVatMinor },
    { kind: "other" as const, label: "Other fees", fee: p.feeOtherMinor },
  ];
  return list.flatMap(({ kind, label, fee }) => {
    const share = fee ? Number((BigInt(fee) * BigInt(amountMinor)) / BigInt(price)) : 0;
    return share > 0 ? [{ kind, label, amount: minorToInput(share) }] : [];
  });
}

export async function recordProjectPayment(actor: Actor, projectId: string, input: { amount: string; date: string; countryCode: string; status?: string }): Promise<string> {
  const { rows, entries } = await visibleTo(actor, [projectId]);
  const p = rows[0];
  if (!p) throw new NotFound();
  const [rates, today] = await Promise.all([companyRates(), companyToday(getDb())]);
  const { add, reason } = dueFor(p, entries, rates);
  if (!add) throw new RuleError(reason!);
  const status = input.status === "pending" ? ("pending" as const) : ("paid" as const);
  let amountMinor: number;
  try {
    amountMinor = toSafeNumber(parseMoneyToMinor(input.amount));
  } catch {
    throw new RuleError("Use a valid amount.");
  }
  if (!(amountMinor > 0)) throw new RuleError("Enter an amount above zero.");
  if (amountMinor > add.remainingMinor) throw new RuleError("That is more than is still owed on this project. Change the price first if it went up.");
  if (status === "paid" && input.date > today) throw new RuleError("Choose today or an earlier date: this records money that has arrived.");
  const entry = {
    entryDate: input.date,
    streamId: p.streamId,
    countryCode: input.countryCode,
    client: p.clientName || p.name,
    description: `Payment for ${p.name}`.slice(0, 500),
    amount: minorToInput(amountMinor),
    currency: add.currency,
    fxRate: rates[add.currency],
    status,
    projectId: p.id,
  };
  const id = isPartner(actor) ? await createMyIncome(actor, entry) : await createIncome(actor, entry);
  const fees = feesFor(p, amountMinor);
  if (fees.length) await setDeductions(actor, id, fees);
  return id;
}

/**
 * Switches one of a project's payments between paid and due. Marking it paid dates it today (the day the money
 * arrived). Everything else on the entry stays; the ordinary update rules decide who may change it.
 */
export async function setProjectPaymentStatus(actor: Actor, projectId: string, entryId: string, paid: boolean): Promise<void> {
  const { rows, entries } = await visibleTo(actor, [projectId]);
  const e = entries.find((x) => x.id === entryId);
  if (!rows[0] || !e) throw new NotFound();
  if ((e.status === "paid") === paid) return;
  const input: IncomeInput = {
    entryDate: paid ? await companyToday(getDb()) : e.entryDate,
    streamId: e.streamId,
    countryCode: e.countryCode,
    client: e.client,
    description: e.description,
    amount: minorToInput(e.amountMinor),
    currency: e.currency,
    fxRate: rateToInput(e.fxRateToBase),
    invoiceRef: e.invoiceRef ?? undefined,
    status: paid ? "paid" : "pending",
    representativeId: e.representativeId,
    projectId: e.projectId,
    notes: e.notes ?? undefined,
  };
  if (isPartner(actor)) await updateMyIncome(actor, e.id, input);
  else await updateIncome(actor, e.id, input);
}
