import { Badge } from "@/components/ui/Badge";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/States";
import { StatCard } from "@/components/ui/StatCard";
import { requirePerm } from "@/lib/auth/session";
import { myDashboard, type DashboardData, type StreamFigures } from "@/lib/dal/partner-dashboard";
import { myTrends, type Trend } from "@/lib/dal/partner-reports";
import { myAssignments } from "@/lib/dal/stream-partners";
import { hasPerm } from "@/lib/dal/guard";
import { dueLabel, fmtDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { convertMinor, formatShown } from "@/lib/display-currency";
import { BarList } from "@/components/charts/BarList";
import { Donut } from "@/components/charts/Donut";
import { TrendChart } from "@/components/charts/LazyTrendChart";
import { myCharts } from "@/lib/dal/partner-charts";
import { chosenDisplay, suggestPerBase } from "@/lib/display-currency-server";
import { CurrencySwitcher } from "@/components/partner/CurrencySwitcher";
import { lastRates } from "@/lib/dal/partner-writes";
import { COMMON_CURRENCIES } from "@/lib/display-currency";

export const metadata = { title: "My dashboard" };

type Payment = DashboardData["upcomingPayments"][number];
type Task = DashboardData["tasks"]["upcoming"][number];

/** A partner's own page. Everything on it comes through lib/dal/scope.ts: only their streams and countries. */
export default async function MyDashboardPage() {
  const actor = await requirePerm("stream_partner");
  const [mine, d, tr, ch] = await Promise.all([myAssignments(actor), myDashboard(actor), myTrends(actor), myCharts(actor)]);
  const canExport = hasPerm(actor, "stream_partner", "export");
  const base = d.baseCurrency;
  const rates = await lastRates(actor, base);
  const display = await chosenDisplay(base, mine.countries.map((c) => c.code), rates);
  const shown = display?.currency ?? base;
  const money = (minor: number) => formatShown(minor, base, display, { cents: false });
  const conv = (minor: number) => convertMinor(minor, base, display).minor;
  const suggestions: Record<string, number> = {};
  for (const c of COMMON_CURRENCIES) {
    const v = suggestPerBase(rates, c);
    if (v) suggestions[c] = v;
  }

  if (!d.hasData) {
    return (
      <>
        <PageHeader title="My dashboard" subtitle="A quick look at your money this month: what came in, what went out, and what you kept." />
        <Card>
          <EmptyState title="Nothing to show yet">
            {mine.streams.length === 0
              ? "An admin hasn't given you a stream yet. Once they do, and give you at least one country, your numbers will appear here."
              : "An admin hasn't given you a country yet. You'll see your data here as soon as they do."}
          </EmptyState>
        </Card>
      </>
    );
  }

  const o = d.overall;
  const streamColumns: Column<StreamFigures>[] = [
    { key: "stream", header: "Stream", cell: (s) => <span className="font-semibold text-ink">{s.stream}</span> },
    { key: "rev", header: "Revenue this month", align: "right", cell: (s) => money(s.revenueMonthBaseMinor) },
    { key: "pending", header: "Still to come", align: "right", hideBelow: "md", cell: (s) => money(s.pendingBaseMinor) },
    { key: "costs", header: "Costs this month", align: "right", hideBelow: "sm", cell: (s) => money(s.costsMonthBaseMinor) },
    { key: "net", header: "Net this month", align: "right", cell: (s) => <span className={s.netMonthBaseMinor < 0 ? "text-danger-text" : "text-ink"}>{money(s.netMonthBaseMinor)}</span> },
    { key: "nettotal", header: "Net, all time", align: "right", hideBelow: "lg", cell: (s) => money(s.netTotalBaseMinor) },
  ];
  const pct = (v: number | null) => (v === null ? "no earlier figure" : `${v > 0 ? "+" : ""}${v}%`);
  const trendColumns: Column<Trend>[] = [
    { key: "period", header: "Period", cell: (x) => <span className="font-semibold text-ink">{x.label}</span> },
    { key: "rev", header: "Revenue", align: "right", cell: (x) => <div><p className="text-ink">{money(x.current.revenueBaseMinor)}</p><p className="text-xs text-muted">before {money(x.previous.revenueBaseMinor)} · {pct(x.revenueChangePct)}</p></div> },
    { key: "profit", header: "Profit", align: "right", cell: (x) => <div><p className={x.current.profitBaseMinor < 0 ? "text-danger-text" : "text-ink"}>{money(x.current.profitBaseMinor)}</p><p className="text-xs text-muted">before {money(x.previous.profitBaseMinor)} · {pct(x.profitChangePct)}</p></div> },
    { key: "margin", header: "Margin", align: "right", hideBelow: "sm", cell: (x) => <div><p className="text-ink">{x.current.marginPct === null ? "No revenue" : `${x.current.marginPct}%`}</p><p className="text-xs text-muted">before {x.previous.marginPct === null ? "no revenue" : `${x.previous.marginPct}%`}</p></div> },
  ];
  const paymentColumns: Column<Payment>[] = [
    {
      key: "what",
      header: "Payment",
      cell: (p) => (
        <div className="min-w-0">
          <p className="clamp-2 font-semibold text-ink">{p.vendor}</p>
          <p className="clamp-2 text-sm text-muted">{[p.category, p.stream, p.billingCycle].filter(Boolean).join(" · ")}</p>
        </div>
      ),
    },
    { key: "due", header: "Due", cell: (p) => <span className="text-ink-2">{fmtDate(p.nextDueDate)} · {dueLabel(p.daysUntilDue)}</span> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (p) => (
        <div>
          <p className="text-ink">{formatMoney(p.amountMinor, p.currency)}</p>
          {p.currency !== shown && <p className="text-xs text-muted">{formatShown(p.amountBaseMinor, base, display)} in {shown}</p>}
        </div>
      ),
    },
  ];
  const taskColumns: Column<Task>[] = [
    { key: "title", header: "Task", cell: (t) => <span className="clamp-2 font-semibold text-ink">{t.title}</span> },
    { key: "stream", header: "Stream", hideBelow: "sm", cell: (t) => <span className="text-ink-2">{t.stream}</span> },
    { key: "due", header: "Deadline", cell: (t) => (t.dueDate ? <span className={t.overdue ? "text-danger-text" : "text-ink-2"}>{fmtDate(t.dueDate)}</span> : <span className="text-muted">No deadline</span>) },
    { key: "status", header: "", align: "right", cell: (t) => (t.overdue ? <Badge tone="red">Overdue</Badge> : <Badge>{t.status.replace("_", " ")}</Badge>) },
  ];

  return (
    <>
      <PageHeader
        title="My dashboard"
        subtitle={`${mine.streams.map((s) => s.name).join(", ")} · ${mine.countries.map((c) => c.name).join(", ")} · in ${shown}`}
        actions={
          <>
            <ButtonLink href="/my-dashboard/calendar" variant="secondary">Calendar</ButtonLink>
            <ButtonLink href="/my-dashboard/income" variant="secondary">Income</ButtonLink>
            <ButtonLink href="/my-dashboard/streams" variant="secondary">Streams</ButtonLink>
            <ButtonLink href="/my-dashboard/marketing" variant="secondary">Outreach</ButtonLink>
            <ButtonLink href="/my-dashboard/expenses" variant="secondary">Expenses</ButtonLink>
            <ButtonLink href="/my-dashboard/subscriptions" variant="secondary">Subscriptions</ButtonLink>
            <ButtonLink href="/my-dashboard/tasks" variant="secondary">Tasks</ButtonLink>
            <ButtonLink href="/my-dashboard/projects" variant="secondary">Projects</ButtonLink>
            <ButtonLink href="/my-dashboard/team" variant="secondary">My team</ButtonLink>
          </>
        }
      />

      <CurrencySwitcher base={base} current={display} suggestions={suggestions} />

      <div className="mb-[var(--space-gap)] grid grid-cols-1 gap-cards @min-[34rem]:grid-cols-2 @min-[60rem]:grid-cols-4">
        <StatCard label="Revenue this month" value={money(o.revenueMonthBaseMinor)} detail="Income that has been paid" />
        <StatCard label="Costs this month" value={money(o.costsMonthBaseMinor)} detail="Expenses and subscriptions paid" />
        <StatCard label="Net this month" value={money(o.netMonthBaseMinor)} noteTone={o.netMonthBaseMinor < 0 ? "red" : "green"} note={o.netMonthBaseMinor < 0 ? "Costs are ahead" : "Revenue minus costs"} />
        <StatCard label="Still to come" value={money(o.pendingBaseMinor)} detail="Income not paid yet" />
      </div>
      <div className="mb-[var(--space-gap)] grid grid-cols-1 gap-cards @min-[34rem]:grid-cols-2 @min-[60rem]:grid-cols-4">
        <StatCard label="Revenue, all time" value={money(o.revenueTotalBaseMinor)} detail="Paid income" />
        <StatCard label="Net, all time" value={money(o.netTotalBaseMinor)} detail="Paid income minus costs" />
        <StatCard label="Open tasks" value={String(d.tasks.open)} noteTone={d.tasks.overdue ? "red" : "green"} note={d.tasks.overdue ? `${d.tasks.overdue} overdue` : "None overdue"} />
        <StatCard label="Profit margin, this month" value={o.revenueMonthBaseMinor ? `${Math.round((o.netMonthBaseMinor / o.revenueMonthBaseMinor) * 1000) / 10}%` : "No revenue"} detail="Net as a share of revenue" />
        <StatCard label="Payments due in 30 days" value={money(d.dueWithin30DaysBaseMinor)} detail="Subscriptions and renewals" />
      </div>

      <div className="mb-[var(--space-gap)] grid grid-cols-1 gap-cards @min-[60rem]:grid-cols-12">
        <Card className="@min-[60rem]:col-span-8">
          <CardHeader title="Revenue, expenses and profit" subtitle={`${mine.streams.map((s) => s.name).join(", ")} · by month, last 12 months`} />
          <TrendChart
            data={ch.monthly.map((m) => ({ month: m.month, revenue: conv(m.revenueBaseMinor), expenses: conv(m.expensesBaseMinor), profit: conv(m.profitBaseMinor) }))}
            currency={shown}
            label={`Your revenue, expenses and profit by month, ${ch.from} to ${ch.to}`}
            partialLast={ch.lastMonthPartial}
          />
        </Card>
        <Card className="@min-[60rem]:col-span-4">
          <CardHeader title="Revenue by stream" subtitle="Paid, last 12 months" />
          {ch.byStream.length === 0 ? (
            <p className="text-sm text-muted">No paid revenue in this period.</p>
          ) : (
            <Donut caption="Your revenue by stream" centerLabel="12 months" currency={shown} items={ch.byStream.map((x) => ({ key: String(x.id), label: x.name, value: conv(x.totalBaseMinor) }))} />
          )}
        </Card>
        {ch.countryCount > 1 && (
          <Card className="@min-[60rem]:col-span-12">
            <CardHeader title="Revenue by country" subtitle="Paid, last 12 months, your countries only" />
            <BarList currency={shown} items={ch.byCountry.map((c) => ({ key: c.code, tag: c.code, label: c.name, value: conv(c.totalBaseMinor) }))} />
          </Card>
        )}
      </div>

      <div className="mb-[var(--space-gap)] grid grid-cols-1 gap-cards @min-[60rem]:grid-cols-2">
        <Card>
          <CardHeader title="Top clients" subtitle="Paid, last 12 months" />
          <BarList currency={shown} items={ch.topClients.map((c) => ({ key: c.client, label: c.client, value: conv(c.totalBaseMinor) }))} />
        </Card>
        <Card>
          <CardHeader title="Expenses by category" subtitle="Last 12 months, your streams only" />
          <BarList currency={shown} items={ch.expensesByCategory.map((c) => ({ key: c.category, label: c.category, value: conv(c.totalBaseMinor) }))} />
        </Card>
      </div>

      <div className="flex flex-col gap-[var(--space-gap)]">
        <Card>
          <CardHeader title="Compared with before" subtitle={`This month, quarter and year against the one before · in ${shown}. The current period is still running.`} />
          <DataTable caption="Comparison with the previous period" columns={trendColumns} rows={tr.trends} rowKey={(x) => x.period} />
        </Card>
        {canExport && (
          <Card>
            <CardHeader title="Download my figures" subtitle="A CSV file of your own streams and countries for this year so far" />
            <div className="flex flex-wrap gap-3 px-5 pb-5">
              <a href="/api/my-dashboard/export?kind=income" className={buttonClass("secondary")}>Income</a>
              <a href="/api/my-dashboard/export?kind=expenses" className={buttonClass("secondary")}>Expenses</a>
              <a href="/api/my-dashboard/export?kind=projects" className={buttonClass("secondary")}>Projects</a>
            </div>
          </Card>
        )}
        <Card>
          <CardHeader title="By stream" subtitle={`Revenue, costs and net for each of your streams · ${d.monthLabel}`} />
          <DataTable caption="Figures by stream" columns={streamColumns} rows={d.perStream} rowKey={(s) => String(s.streamId)} />
        </Card>
        <Card>
          <CardHeader title="Upcoming payments and renewals" subtitle="Each amount shows its own currency, and its value in the base currency when different" />
          {d.upcomingPayments.length === 0 ? (
            <EmptyState title="No upcoming payments">Nothing is due in your streams right now.</EmptyState>
          ) : (
            <DataTable caption="Upcoming payments" columns={paymentColumns} rows={d.upcomingPayments} rowKey={(p) => p.id} />
          )}
        </Card>
        <Card>
          <CardHeader title="Tasks and deadlines" subtitle="Open tasks in your streams, soonest first" />
          {d.tasks.upcoming.length === 0 ? (
            <EmptyState title="No open tasks">Tasks in your streams will appear here.</EmptyState>
          ) : (
            <DataTable caption="Open tasks" columns={taskColumns} rows={d.tasks.upcoming} rowKey={(t) => t.id} />
          )}
        </Card>
      </div>
    </>
  );
}
