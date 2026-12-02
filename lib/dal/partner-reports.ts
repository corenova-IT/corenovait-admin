import "server-only";
import { and, asc, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { minorToDecimal, toCsv } from "@/lib/csv";
import { addDays, addMonths } from "@/lib/dates";
import { getDb, schema } from "@/lib/db";
import { actorRef, writeAudit } from "./audit";
import { marginPct, pctChange } from "./analytics";
import type { Actor } from "./guard";
import { requirePerm } from "./guard";
import { companyToday } from "./payments";
import { computeDashboard, myConds } from "./partner-dashboard";
import { myProjectMoney } from "./project-money";
import { moneyRowsWhere, notHiddenFrom, partnerScope } from "./scope";

/**
 * A Partner's own comparisons and downloads. Both read only through lib/dal/scope.ts (the same row rules as their
 * dashboard): their streams AND countries, nothing archived, nothing under a project the Owner hid from them.
 *
 *   - Trends: this month, quarter and year against the one before it. Revenue is paid income; profit is revenue
 *     minus taxes and fees, expenses and employee pay; margin is profit as a share of revenue.
 *   - Downloads: income, expenses or projects as a CSV. Needs the export action on their own module and is logged.
 */
const { incomeEntries, expenses, streams, projects } = schema;

export type TrendPeriod = "month" | "quarter" | "year";
export type TrendSide = { from: string; to: string; revenueBaseMinor: number; deductionsBaseMinor: number; costsBaseMinor: number; profitBaseMinor: number; marginPct: number | null };
export type Trend = { period: TrendPeriod; label: string; current: TrendSide; previous: TrendSide; revenueChangePct: number | null; profitChangePct: number | null };
export type MyTrends = { baseCurrency: string; hasData: boolean; today: string; trends: Trend[] };

/** First day and last day of the month, quarter or year that contains `date`. */
export function periodBounds(period: TrendPeriod, date: string): { from: string; to: string } {
  const y = date.slice(0, 4);
  const m = Number(date.slice(5, 7));
  if (period === "year") return { from: `${y}-01-01`, to: `${y}-12-31` };
  const first = period === "quarter" ? `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, "0")}-01` : `${date.slice(0, 7)}-01`;
  return { from: first, to: addDays(addMonths(first, period === "quarter" ? 3 : 1), -1) };
}
/** The same kind of period immediately before the one starting on `from`. */
export function previousBounds(period: TrendPeriod, from: string): { from: string; to: string } {
  const back = period === "year" ? 12 : period === "quarter" ? 3 : 1;
  const start = addMonths(from, -back);
  return { from: start, to: addDays(from, -1) };
}

export async function myTrends(actor: Actor): Promise<MyTrends> {
  const scope = partnerScope(actor);
  const db = getDb();
  const today = await companyToday(db);
  const conds = myConds(db, actor);
  const side = async (r: { from: string; to: string }): Promise<{ side: TrendSide; base: string }> => {
    const d = await computeDashboard(db, scope, conds, r);
    const o = d.overall;
    return {
      base: d.baseCurrency,
      side: { ...r, revenueBaseMinor: o.revenueMonthBaseMinor, deductionsBaseMinor: o.deductionsMonthBaseMinor, costsBaseMinor: o.costsMonthBaseMinor, profitBaseMinor: o.netMonthBaseMinor, marginPct: marginPct(o.netMonthBaseMinor, o.revenueMonthBaseMinor) },
    };
  };
  const labels: Record<TrendPeriod, string> = { month: "This month", quarter: "This quarter", year: "This year" };
  let baseCurrency = "AUD";
  const trends: Trend[] = [];
  if (scope.hasData) {
    for (const period of ["month", "quarter", "year"] as const) {
      const cur = periodBounds(period, today);
      const [c, p] = await Promise.all([side(cur), side(previousBounds(period, cur.from))]);
      baseCurrency = c.base;
      trends.push({ period, label: labels[period], current: c.side, previous: p.side, revenueChangePct: pctChange(c.side.revenueBaseMinor, p.side.revenueBaseMinor), profitChangePct: pctChange(c.side.profitBaseMinor, p.side.profitBaseMinor) });
    }
  }
  return { baseCurrency, hasData: scope.hasData, today, trends };
}

// ---------------------------------------------------------------- downloads
export const exportFilters = z.object({
  kind: z.enum(["income", "expenses", "projects"]).optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
});
export type ExportFilters = z.input<typeof exportFilters>;
const EXPORT_LIMIT = 20_000;

/** The caller's own income, expenses or projects between two dates, as a CSV. Logged in the audit log. */
export async function exportMyFigures(actor: Actor, raw: ExportFilters = {}): Promise<{ filename: string; csv: string; rows: number }> {
  requirePerm(actor, "stream_partner", "export");
  partnerScope(actor);
  const f = exportFilters.parse(raw);
  const kind = f.kind ?? "income";
  const db = getDb();
  const today = await companyToday(db);
  const from = f.from ?? `${today.slice(0, 4)}-01-01`;
  const to = f.to && f.to >= from ? f.to : f.to ? from : today;
  const [s] = await db.select({ b: schema.settings.baseCurrency }).from(schema.settings).where(eq(schema.settings.id, 1));
  const base = (s?.b ?? "AUD").toLowerCase();
  let header: string[];
  let rows: unknown[][];
  if (kind === "income") {
    const r = await db
      .select({ i: incomeEntries, stream: streams.name, project: projects.name })
      .from(incomeEntries)
      .innerJoin(streams, eq(streams.id, incomeEntries.streamId))
      .leftJoin(projects, eq(projects.id, incomeEntries.projectId))
      .where(and(moneyRowsWhere(actor, { streamId: incomeEntries.streamId, countryCode: incomeEntries.countryCode }), notHiddenFrom(db, actor, incomeEntries.projectId), gte(incomeEntries.entryDate, from), lte(incomeEntries.entryDate, to)))
      .orderBy(desc(incomeEntries.entryDate), asc(incomeEntries.id))
      .limit(EXPORT_LIMIT);
    header = ["date", "stream", "country", "project", "client", "description", "amount", "currency", "fx_rate", "status", "invoice_ref", "taxes_and_fees", "after_taxes_and_fees", `amount_${base}`, `after_taxes_and_fees_${base}`];
    rows = r.map(({ i, stream, project }) => [i.entryDate, stream, i.countryCode, project ?? "", i.client, i.description, minorToDecimal(i.amountMinor), i.currency, i.fxRateToBase, i.status, i.invoiceRef ?? "", minorToDecimal(i.deductionsMinor), minorToDecimal(i.amountMinor - i.deductionsMinor), minorToDecimal(i.amountBaseMinor ?? 0), minorToDecimal(i.netBaseMinor ?? 0)]);
  } else if (kind === "expenses") {
    const r = await db
      .select({ e: expenses, stream: streams.name, project: projects.name })
      .from(expenses)
      .innerJoin(streams, eq(streams.id, expenses.streamId))
      .leftJoin(projects, eq(projects.id, expenses.projectId))
      .where(and(moneyRowsWhere(actor, { streamId: expenses.streamId, countryCode: expenses.countryCode }), notHiddenFrom(db, actor, expenses.projectId), isNull(expenses.archivedAt), gte(expenses.expenseDate, from), lte(expenses.expenseDate, to)))
      .orderBy(desc(expenses.expenseDate), asc(expenses.id))
      .limit(EXPORT_LIMIT);
    header = ["date", "stream", "country", "project", "category", "vendor", "description", "amount", "currency", "fx_rate", `amount_${base}`];
    rows = r.map(({ e, stream, project }) => [e.expenseDate, stream, e.countryCode, project ?? "", e.category, e.vendor, e.description, minorToDecimal(e.amountMinor), e.currency, e.fxRateToBase, minorToDecimal(e.amountBaseMinor ?? 0)]);
  } else {
    const o = await myProjectMoney(actor, { from, to });
    header = ["project", "stream", "niche", "lead", `total_amount_${base}`, `pending_${base}`, `taxes_and_fees_${base}`, `after_taxes_and_fees_${base}`, `costs_${base}`, `profit_${base}`, "margin_percent"];
    rows = o.rows.map((p) => [p.name, p.stream ?? "", [p.niche, p.subNiche].filter(Boolean).join(" / "), p.leadName ?? "", minorToDecimal(p.grossBaseMinor), minorToDecimal(p.pendingBaseMinor), minorToDecimal(p.deductionsBaseMinor), minorToDecimal(p.netBaseMinor), minorToDecimal(p.costBaseMinor), minorToDecimal(p.profitBaseMinor), marginPct(p.profitBaseMinor, p.grossBaseMinor) ?? ""]);
  }
  const filename = `my-${kind}-${from}-to-${to}.csv`;
  await writeAudit(db, actorRef(actor), { action: "export", entity: "stream_partner", summary: `${filename}: ${rows.length} rows` });
  return { filename, csv: toCsv(header, rows), rows: rows.length };
}
