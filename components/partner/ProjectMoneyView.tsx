import { DeductionsEditor } from "@/components/partner/DeductionsEditor";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { StatCard } from "@/components/ui/StatCard";
import { fmtDate } from "@/lib/format";
import { formatMoney, minorToInput } from "@/lib/money";
import { formatShown, type DisplayCurrency } from "@/lib/display-currency";
import { marginPct } from "@/lib/dal/analytics";
import type { MoneyEntry, MoneyOverview, ProjectMoneyRow } from "@/lib/dal/project-money";

type Action = (p: { ok?: string; error?: string }, fd: FormData) => Promise<{ ok?: string; error?: string }>;

/**
 * The revenue overview, shared by a partner (their own streams and countries) and by admins: per project the total
 * amount, what taxes and fees took off it, what was left, what the project cost us, and the profit.
 */
export function ProjectMoneyView({ data, entries, saveDeductions, display = null }: { data: MoneyOverview; entries: MoneyEntry[]; saveDeductions: Action; display?: DisplayCurrency | null }) {
  const base = data.baseCurrency;
  const shown = display?.currency ?? base;
  const m = (n: number) => formatShown(n, base, display, { cents: false });
  const t = data.totals;
  const margin = (profit: number, revenue: number) => {
    const v = marginPct(profit, revenue);
    return v === null ? null : `${v}%`;
  };
  const overallMargin = margin(t.profitBaseMinor, t.grossBaseMinor);
  return (
    <>
      <div className="mb-[var(--space-gap)] grid grid-cols-1 gap-cards @min-[34rem]:grid-cols-2 @min-[60rem]:grid-cols-5">
        <StatCard label="Total amount" value={m(t.grossBaseMinor)} detail="Paid income, before taxes and fees" />
        <StatCard label="Taxes and fees" value={m(t.deductionsBaseMinor)} detail="Deducted from that income" />
        <StatCard label="After taxes and fees" value={m(t.netBaseMinor)} detail="What was left" />
        <StatCard label="Costs" value={m(t.expensesBaseMinor + t.payBaseMinor)} detail={`Expenses ${m(t.expensesBaseMinor)} + employee pay ${m(t.payBaseMinor)}`} />
        <StatCard label="Profit" value={m(t.profitBaseMinor)} noteTone={t.profitBaseMinor < 0 ? "red" : "green"} note={overallMargin ? `${overallMargin} profit margin` : "After taxes, fees and all costs"} detail={overallMargin ? "After taxes, fees and all costs" : "No paid income in this period"} />
      </div>
      {t.pendingBaseMinor > 0 && <p className="mb-4 text-sm text-muted">Income not paid yet (not counted above): {m(t.pendingBaseMinor)}.</p>}

      <Card>
        <CardHeader title="By project" subtitle={`${data.from} to ${data.to} · in ${shown}. A project's cost is the pay for people on it plus expenses tagged to it. Monthly salaries (${m(t.payNotInProjectsBaseMinor)}) are not tied to a project, so they are only in the Costs total above.`} />
        {data.rows.length === 0 ? (
          <EmptyState title="No projects yet">Add a project and record some income to see it here.</EmptyState>
        ) : (
          <ul className="flex flex-col">
            {data.rows.map((r) => {
              const mine = entries.filter((e) => e.projectId === r.projectId);
              return (
                <li key={r.projectId ?? "none"} className="border-b border-line/70 px-5 py-4 last:border-b-0">
                  <details>
                    <summary className="cursor-pointer">
                      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="min-w-0 flex-1">
                          <span className="font-semibold text-ink">{r.name}</span>
                          <span className="ml-2 text-sm text-muted">{[r.stream, r.niche && (r.subNiche ? `${r.niche} / ${r.subNiche}` : r.niche), r.leadName && `led by ${r.leadName}`].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className={r.profitBaseMinor < 0 ? "text-danger-text" : "text-ink"}>Profit {m(r.profitBaseMinor)}{margin(r.profitBaseMinor, r.grossBaseMinor) && <span className="ml-1 text-sm text-muted">({margin(r.profitBaseMinor, r.grossBaseMinor)} margin)</span>}</span>
                      </span>
                      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                        <div><dt className="text-muted">Total amount</dt><dd className="text-ink">{r.currencies.length ? r.currencies.map((c) => formatMoney(c.grossMinor, c.currency)).join(" + ") : m(0)}{r.currencies.some((c) => c.currency !== shown) && <span className="block text-xs text-muted">{m(r.grossBaseMinor)} in {shown}</span>}</dd></div>
                        <div><dt className="text-muted">Taxes and fees</dt><dd className="text-ink">{m(r.deductionsBaseMinor)}</dd></div>
                        <div><dt className="text-muted">After taxes and fees</dt><dd className="text-ink">{m(r.netBaseMinor)}</dd></div>
                        <div><dt className="text-muted">Cost</dt><dd className="text-ink">{m(r.costBaseMinor)}</dd></div>
                      </dl>
                      <SideBySide r={r} base={base} display={display} />
                    </summary>
                    <div className="mt-4 flex flex-col gap-4">
                      {mine.length === 0 ? (
                        <p className="text-sm text-muted">No payments in this period.</p>
                      ) : (
                        mine.map((e) => (
                          <div key={e.id} className="rounded-[14px] border border-line p-3">
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink">{e.client || "Payment"}</span>
                              <span className="text-sm text-muted">{fmtDate(e.date)}</span>
                              <Badge tone={e.status === "paid" ? "green" : e.status === "overdue" ? "red" : "amber"}>{e.status === "paid" ? "Paid" : e.status === "overdue" ? "Overdue" : "Not paid yet"}</Badge>
                              <span className="text-ink">{formatMoney(e.amountMinor, e.currency)}</span>
                              <span className="text-sm text-muted">− {formatMoney(e.deductionsMinor, e.currency)} = {formatMoney(e.netMinor, e.currency)}</span>
                            </div>
                            <details>
                              <summary className="cursor-pointer text-sm text-accent-text">Taxes and fees</summary>
                              <div className="mt-3">
                                <DeductionsEditor entryId={e.id} currency={e.currency} initial={e.items.map((i) => ({ kind: i.kind, label: i.label, amount: minorToInput(i.amountMinor) }))} action={saveDeductions} />
                              </div>
                            </details>
                          </div>
                        ))
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

/**
 * One box per project showing the currencies side by side: what came in (in the currency it was paid in), what it cost
 * (in the currency each expense was paid in; employee pay is held in the base currency), and the profit in the
 * base currency and in the currency chosen on the switcher. Rates are the ones typed on each entry.
 */
function SideBySide({ r, base, display }: { r: ProjectMoneyRow; base: string; display: DisplayCurrency | null }) {
  const earned = r.currencies.map((c) => formatMoney(c.grossMinor, c.currency));
  const spent = r.expenseCurrencies.map((c) => formatMoney(c.totalMinor, c.currency));
  const pay = r.costBaseMinor - r.expensesBaseMinor;
  if (pay > 0) spent.push(`${formatMoney(pay, base)} employee pay`);
  if (!earned.length && !spent.length) return null;
  const profit = [formatMoney(r.profitBaseMinor, base)];
  if (display) profit.push(formatShown(r.profitBaseMinor, base, display));
  return (
    <div className="mt-3 grid gap-3 rounded-[14px] border border-line p-3 text-sm sm:grid-cols-3">
      <div><div className="text-muted">Came in</div><div className="text-ink">{earned.length ? earned.map((x) => <div key={x}>{x}</div>) : "Nothing paid yet"}</div></div>
      <div><div className="text-muted">Cost</div><div className="text-ink">{spent.length ? spent.map((x) => <div key={x}>{x}</div>) : "No costs"}</div></div>
      <div><div className="text-muted">Profit</div><div className={r.profitBaseMinor < 0 ? "text-danger-text" : "text-ink"}>{profit.map((x) => <div key={x}>{x}</div>)}</div></div>
    </div>
  );
}
