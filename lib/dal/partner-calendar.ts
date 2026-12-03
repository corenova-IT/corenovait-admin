import "server-only";
import { and, asc, eq, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { addDays, daysBetween, dueDatesUntil } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { CalendarItem } from "@/lib/work";
import { localParts, zonedToUtc } from "@/lib/zoned";
import { createEvent, deleteEvent, loadEvents, moveEvent, overlapping, updateEvent, type EventInput, type SeriesChoice } from "./calendar";
import type { Actor } from "./guard";
import { companyTimezone } from "./marketing";
import { moneyRowsWhere, notHiddenFrom, partnerScope, streamRowsWhere } from "./scope";

/**
 * A Partner's calendar. A Partner has no "calendar" module, so this file is the only way they reach it:
 *
 *   - Events: only the ones they created themselves, and nobody else can be invited (so they can never
 *     see, or be shown, another person's event or the list of people). Repeating events, moving and
 *     deleting work as they do for everyone, through lib/dal/calendar.ts in its "own only" mode.
 *   - Task deadlines, subscription due dates and employee pay dates: only rows in the partner's own streams
 *     and countries (tasks: the stream), read through lib/dal/scope.ts. Nothing under a project the Owner
 *     hid from them, nothing archived, nothing company-wide.
 */
const { tasks, subscriptions, employeePayRecords: pay, users, projects, incomeEntries, expenses } = schema;

export async function myCalendar(actor: Actor, from: string, to: string): Promise<{ timezone: string; today: string; items: CalendarItem[] }> {
  const scope = partnerScope(actor);
  if (to < from || daysBetween(from, to) > 62) throw new (await import("./guard")).RuleError("Choose a shorter date range.");
  const db = getDb();
  const tz = await companyTimezone(db);
  const fromUtc = zonedToUtc(from, tz);
  const toUtc = zonedToUtc(addDays(to, 1), tz);
  const today = localParts(new Date(), tz).date;
  const [base] = await db.select({ b: schema.settings.baseCurrency }).from(schema.settings).where(eq(schema.settings.id, 1));
  const baseCurrency = base?.b ?? "AUD";

  const evs = await loadEvents(db, actor, overlapping(fromUtc, toUtc, from), tz, { range: { from, to, fromUtc, toUtc }, ownOnly: true });
  const items: CalendarItem[] = evs.map((e) => e.item);
  if (!scope.hasData) return { timezone: tz, today, items };

  const [deadlines, subs, payRows, deliveries, paidIn, paidOut] = await Promise.all([
    db
      .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate, status: tasks.status })
      .from(tasks)
      .where(and(streamRowsWhere(actor, { streamId: tasks.streamId }), notHiddenFrom(db, actor, tasks.projectId), isNull(tasks.archivedAt), isNotNull(tasks.dueDate), gte(tasks.dueDate, from), lte(tasks.dueDate, to)))
      .orderBy(asc(tasks.dueDate), asc(tasks.id))
      .limit(500),
    db
      .select({ id: subscriptions.id, vendor: subscriptions.vendor, nextDueDate: subscriptions.nextDueDate, billingCycle: subscriptions.billingCycle, amountBaseMinor: subscriptions.amountBaseMinor })
      .from(subscriptions)
      .where(and(moneyRowsWhere(actor, { streamId: subscriptions.streamId, countryCode: subscriptions.countryCode }), eq(subscriptions.status, "active")))
      .limit(500),
    db
      .select({ id: pay.id, name: users.fullName, email: users.email, costDate: pay.costDate, status: pay.status, amountBaseMinor: pay.amountBaseMinor })
      .from(pay)
      .innerJoin(users, eq(users.id, pay.employeeUserId))
      .where(and(moneyRowsWhere(actor, { streamId: pay.streamId, countryCode: pay.countryCode }), isNotNull(pay.costDate), gte(pay.costDate, from), lte(pay.costDate, to)))
      .orderBy(asc(pay.costDate), asc(pay.id))
      .limit(500),
    db
      .select({ id: projects.id, name: projects.name, dueOn: projects.dueOn })
      .from(projects)
      .where(and(streamRowsWhere(actor, { streamId: projects.streamId }), notHiddenFrom(db, actor, projects.id), eq(projects.active, true), eq(projects.status, "ongoing"), isNotNull(projects.dueOn), gte(projects.dueOn, from), lte(projects.dueOn, to)))
      .limit(500),
    db
      .select({ id: incomeEntries.id, client: incomeEntries.client, date: incomeEntries.entryDate, amountMinor: incomeEntries.amountMinor, currency: incomeEntries.currency })
      .from(incomeEntries)
      .where(and(moneyRowsWhere(actor, { streamId: incomeEntries.streamId, countryCode: incomeEntries.countryCode }), notHiddenFrom(db, actor, incomeEntries.projectId), eq(incomeEntries.status, "paid"), gte(incomeEntries.entryDate, from), lte(incomeEntries.entryDate, to)))
      .limit(500),
    // a subscription marked as paid becomes an expense
    db
      .select({ id: expenses.id, vendor: expenses.vendor, date: expenses.expenseDate, amountMinor: expenses.amountMinor, currency: expenses.currency })
      .from(expenses)
      .where(and(moneyRowsWhere(actor, { streamId: expenses.streamId, countryCode: expenses.countryCode }), isNull(expenses.archivedAt), isNotNull(expenses.subscriptionId), gte(expenses.expenseDate, from), lte(expenses.expenseDate, to)))
      .limit(500),
  ]);

  const allDay = (kind: CalendarItem["kind"], key: string, id: string, title: string, date: string, href: string, meta: string, overdue = false): CalendarItem => ({ key, kind, id, title, date, endDate: date, time: null, endTime: null, editable: false, href, meta, overdue });
  for (const d of deliveries) items.push(allDay("deadline", `delivery-${d.id}`, d.id, `Deliver: ${d.name}`, d.dueOn!, "/my-dashboard/projects", d.dueOn! < today ? "overdue" : "delivery date", d.dueOn! < today));
  for (const r of paidIn) items.push(allDay("paid", `in-${r.id}`, r.id, `Received: ${r.client || "payment"}`, r.date, "/my-dashboard/income", formatMoney(r.amountMinor, r.currency)));
  for (const r of paidOut) items.push(allDay("paid", `out-${r.id}`, r.id, `Paid: ${r.vendor || "subscription"}`, r.date, "/my-dashboard/expenses", formatMoney(r.amountMinor, r.currency)));

  for (const t of deadlines) {
    items.push({
      key: `task-${t.id}`,
      kind: "task",
      id: t.id,
      title: t.title,
      date: t.dueDate!,
      endDate: t.dueDate!,
      time: null,
      endTime: null,
      editable: false,
      href: "/my-dashboard/tasks",
      meta: t.status === "done" ? "done" : t.dueDate! < today ? "overdue" : t.status.replace("_", " "),
      overdue: t.status !== "done" && t.dueDate! < today,
    });
  }
  for (const s of subs) {
    for (const d of dueDatesUntil(s.nextDueDate, s.billingCycle, to)) {
      if (d < from) continue;
      items.push({
        key: `payment-${s.id}-${d}`,
        kind: "payment",
        id: s.id,
        title: s.vendor,
        date: d,
        endDate: d,
        time: null,
        endTime: null,
        editable: false,
        href: "/my-dashboard/subscriptions",
        meta: `${formatMoney(Number(s.amountBaseMinor ?? 0), baseCurrency, { cents: false })}${d < today ? " · overdue" : ""}`,
        overdue: d < today,
      });
    }
  }
  for (const p of payRows) {
    items.push({
      key: `pay-${p.id}`,
      kind: p.status === "paid" ? "paid" : "payment",
      id: p.id,
      title: `Pay: ${p.name || p.email}`,
      date: p.costDate!,
      endDate: p.costDate!,
      time: null,
      endTime: null,
      editable: false,
      href: "/my-dashboard/team",
      meta: `${formatMoney(Number(p.amountBaseMinor ?? 0), baseCurrency, { cents: false })}${p.status === "paid" ? " · paid" : ""}`,
    });
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title));
  return { timezone: tz, today, items };
}

export async function createMyEvent(actor: Actor, input: EventInput): Promise<string> {
  partnerScope(actor);
  return createEvent(actor, input, true);
}
export async function updateMyEvent(actor: Actor, id: string, input: EventInput, choice: SeriesChoice = {}): Promise<void> {
  partnerScope(actor);
  return updateEvent(actor, id, input, choice, true);
}
export async function moveMyEvent(actor: Actor, id: string, toDate: string, opts: { occurrence?: string | null } = {}): Promise<void> {
  partnerScope(actor);
  return moveEvent(actor, id, toDate, { ...opts, ownOnly: true });
}
export async function deleteMyEvent(actor: Actor, id: string, choice: SeriesChoice = {}): Promise<void> {
  partnerScope(actor);
  return deleteEvent(actor, id, choice, true);
}
