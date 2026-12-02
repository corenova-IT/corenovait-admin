import "server-only";
import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { addDays, addMonths, monthsBetween } from "@/lib/dates";
import { requirePerm, type Actor } from "./guard";
import { ensureMonthlyPay } from "./employee-pay";
import { companyToday } from "./payments";
import { moneyRowsWhere, notHiddenFrom, partnerScope } from "./scope";

/**
 * The three graphs on a partner's dashboard: revenue, expenses and profit by month, revenue by stream and revenue by
 * country, for the last 12 months. Every query uses the row conditions built by lib/dal/scope.ts (moneyRowsWhere and notHiddenFrom), so
 * only rows in the partner's own streams AND countries are counted, never an archived row, never a project the Owner
 * hid from them, and never another partner's or the company's figures. Revenue is paid income; profit is revenue minus
 * taxes and fees, expenses and employee pay (each counted once), the same as the admin Overview.
 */
const { incomeEntries, expenses, streams, countries, settings, employeePayRecords: pay } = schema;

const n = (v: unknown) => Number(v ?? 0);
const incMonth = sql<string>`date_format(${incomeEntries.entryDate}, '%Y-%m')`;
const expMonth = sql<string>`date_format(${expenses.expenseDate}, '%Y-%m')`;
const payMonth = sql<string>`date_format(${pay.costDate}, '%Y-%m')`;
const paid = sql`${incomeEntries.status} = 'paid'`;
const paidSum = sql<string>`coalesce(sum(case when ${paid} then ${incomeEntries.amountBaseMinor} else 0 end), 0)`;
const dedSum = sql<string>`coalesce(sum(case when ${paid} then ${incomeEntries.amountBaseMinor} - ${incomeEntries.netBaseMinor} else 0 end), 0)`;

export type PartnerCharts = {
  baseCurrency: string;
  hasData: boolean;
  from: string;
  to: string;
  monthly: Array<{ month: string; revenueBaseMinor: number; expensesBaseMinor: number; profitBaseMinor: number }>;
  /** the last month is still running */
  lastMonthPartial: boolean;
  byStream: Array<{ id: number; name: string; totalBaseMinor: number }>;
  byCountry: Array<{ code: string; name: string; totalBaseMinor: number }>;
  /** how many countries the partner has: the country graph only means something with more than one */
  countryCount: number;
  /** their own expenses by category (employee pay is not an expense category) */
  expensesByCategory: Array<{ category: string; totalBaseMinor: number }>;
  /** their own paid income by client name */
  topClients: Array<{ client: string; totalBaseMinor: number }>;
};

export async function myCharts(actor: Actor): Promise<PartnerCharts> {
  requirePerm(actor, "stream_partner", "view");
  const scope = partnerScope(actor);
  const db = getDb();
  const [s] = await db.select({ base: settings.baseCurrency }).from(settings).where(eq(settings.id, 1));
  const baseCurrency = s?.base ?? "AUD";
  const today = await companyToday(db);
  const thisMonth = today.slice(0, 7);
  const from = addMonths(`${thisMonth}-01`, -11);
  const empty: PartnerCharts = { baseCurrency, hasData: scope.hasData, from, to: today, monthly: [], lastMonthPartial: false, byStream: [], byCountry: [], countryCount: scope.countryCodes.length, expensesByCategory: [], topClients: [] };
  if (!scope.hasData) return empty;

  await ensureMonthlyPay(db, today);
  // the row conditions come from lib/dal/scope.ts: own streams AND countries, never archived, never an Owner-hidden project
  const conds = {
    income: and(moneyRowsWhere(actor, { streamId: incomeEntries.streamId, countryCode: incomeEntries.countryCode }), notHiddenFrom(db, actor, incomeEntries.projectId)),
    expense: and(moneyRowsWhere(actor, { streamId: expenses.streamId, countryCode: expenses.countryCode }), isNull(expenses.archivedAt)),
    pay: and(moneyRowsWhere(actor, { streamId: pay.streamId, countryCode: pay.countryCode }), isNotNull(pay.costDate)),
  };
  const inWindow = and(gte(incomeEntries.entryDate, from), lte(incomeEntries.entryDate, today));
  const [incRows, expRows, payRows, streamRows, countryRows, categoryRows, clientRows] = await Promise.all([
    db.select({ month: incMonth, revenue: paidSum, ded: dedSum }).from(incomeEntries).where(and(conds.income, inWindow)).groupBy(incMonth),
    db
      .select({ month: expMonth, total: sql<string>`coalesce(sum(${expenses.amountBaseMinor}), 0)` })
      .from(expenses)
      .where(and(conds.expense, gte(expenses.expenseDate, from), lte(expenses.expenseDate, today)))
      .groupBy(expMonth),
    db
      .select({ month: payMonth, total: sql<string>`coalesce(sum(${pay.amountBaseMinor}), 0)` })
      .from(pay)
      .where(and(conds.pay, gte(pay.costDate, from), lte(pay.costDate, today)))
      .groupBy(payMonth),
    db
      .select({ id: streams.id, name: streams.name, total: paidSum })
      .from(incomeEntries)
      .innerJoin(streams, eq(streams.id, incomeEntries.streamId))
      .where(and(conds.income, inWindow))
      .groupBy(streams.id, streams.name)
      .orderBy(desc(paidSum)),
    db
      .select({ code: countries.code, name: countries.name, sort: countries.sort, total: paidSum })
      .from(incomeEntries)
      .innerJoin(countries, eq(countries.code, incomeEntries.countryCode))
      .where(and(conds.income, inWindow))
      .groupBy(countries.code, countries.name, countries.sort)
      .orderBy(desc(paidSum)),
    db
      .select({ category: expenses.category, total: sql<string>`coalesce(sum(${expenses.amountBaseMinor}), 0)` })
      .from(expenses)
      .where(and(conds.expense, gte(expenses.expenseDate, from), lte(expenses.expenseDate, today)))
      .groupBy(expenses.category)
      .orderBy(desc(sql`sum(${expenses.amountBaseMinor})`))
      .limit(8),
    db
      .select({ client: incomeEntries.client, total: paidSum })
      .from(incomeEntries)
      .where(and(conds.income, inWindow))
      .groupBy(incomeEntries.client)
      .orderBy(desc(paidSum))
      .limit(8),
  ]);

  const monthly = monthsBetween(from, today).map((m) => {
    const i = incRows.find((x) => x.month === m);
    const revenue = n(i?.revenue);
    const spent = n(expRows.find((x) => x.month === m)?.total) + n(payRows.find((x) => x.month === m)?.total);
    return { month: m, revenueBaseMinor: revenue, expensesBaseMinor: spent, profitBaseMinor: revenue - n(i?.ded) - spent };
  });
  return {
    ...empty,
    monthly,
    lastMonthPartial: addDays(today, 1).slice(0, 7) === thisMonth,
    byStream: streamRows.filter((r) => n(r.total) > 0).map((r) => ({ id: r.id, name: r.name, totalBaseMinor: n(r.total) })),
    expensesByCategory: categoryRows.filter((r) => n(r.total) > 0).map((r) => ({ category: r.category, totalBaseMinor: n(r.total) })),
    topClients: clientRows.filter((r) => n(r.total) > 0 && r.client).map((r) => ({ client: r.client, totalBaseMinor: n(r.total) })),
    byCountry: countryRows.filter((r) => n(r.total) > 0).map((r) => ({ code: r.code, name: r.name, totalBaseMinor: n(r.total) })),
  };
}
