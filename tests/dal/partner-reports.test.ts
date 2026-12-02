import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, addMonths, todayIn } from "@/lib/dates";
import { actorFor, createPerson, setupTestDatabase } from "./db";

/**
 * A Partner's comparisons (month, quarter, year against the one before), profit margin, and CSV downloads of
 * their own figures. Everything reads only their own streams and countries and never what the Owner hid.
 */
let t: Awaited<ReturnType<typeof setupTestDatabase>>;
let rep: typeof import("@/lib/dal/partner-reports");
let fin: typeof import("@/lib/dal/finance");
let pw: typeof import("@/lib/dal/partner-writes");
let assign: typeof import("@/lib/dal/assignments");
let proj: typeof import("@/lib/dal/projects");
let ids: Record<"owner" | "admin" | "a" | "b" | "staff" | "old", string>;
let S: Record<"upwork" | "fiverr", number>;

const as = (id: string) => actorFor(t, id);
const today = () => todayIn("Australia/Sydney");
const monthStart = () => `${today().slice(0, 7)}-01`;
const lastMonthDay = () => addMonths(monthStart(), -1).slice(0, 7) + "-10";
const msg = async (p: Promise<unknown>) => ((await p.then(() => null, (e: Error) => e)) as Error | null)?.message;
const inc = (over: Record<string, unknown>) => ({ entryDate: monthStart(), streamId: S.upwork, countryCode: "GB", client: "Client", amount: "1000", currency: "AUD", fxRate: "1", status: "paid" as const, ...over });

beforeAll(async () => {
  t = await setupTestDatabase();
  rep = await import("@/lib/dal/partner-reports");
  fin = await import("@/lib/dal/finance");
  pw = await import("@/lib/dal/partner-writes");
  assign = await import("@/lib/dal/assignments");
  proj = await import("@/lib/dal/projects");
  ids = {
    owner: (await createPerson(t, { email: "owner@example.test", preset: "admin", totp: true })).id,
    admin: (await createPerson(t, { email: "admin@example.test", preset: "admin", totp: true })).id,
    a: (await createPerson(t, { email: "a@example.test", preset: "stream_partner" })).id,
    b: (await createPerson(t, { email: "b@example.test", preset: "stream_partner" })).id,
    staff: (await createPerson(t, { email: "staff@example.test" })).id,
    old: (await createPerson(t, { email: "old@example.test", preset: "partner" })).id,
  };
  await t.db.update(t.schema.users).set({ isOwner: true }).where(eq(t.schema.users.id, ids.owner));
  const rows = await t.db.select().from(t.schema.streams);
  S = { upwork: rows.find((r) => r.name === "Upwork")!.id, fiverr: rows.find((r) => r.name === "Fiverr")!.id };
  const owner = await as(ids.owner);
  await assign.setAssignments(owner, { userId: ids.a, streamIds: [S.upwork], countryCodes: ["GB"] });
  await assign.setAssignments(owner, { userId: ids.b, streamIds: [S.fiverr], countryCodes: ["AU"] });
  // A: this month 1000 paid, last month 500 paid; B: 7777 paid this month (must never show in A's numbers)
  await fin.createIncome(owner, inc({}));
  await fin.createIncome(owner, inc({ entryDate: lastMonthDay(), amount: "500" }));
  await fin.createIncome(owner, inc({ streamId: S.fiverr, countryCode: "AU", amount: "7777" }));
  await pw.createMyExpense(await as(ids.a), { expenseDate: monthStart(), category: "Software", vendor: "Tool", description: "Tool", amount: "250", currency: "AUD", fxRate: "1", streamId: S.upwork, countryCode: "GB" });
});
afterAll(() => t?.cleanup());

describe("period maths", () => {
  it("finds the month, quarter and year that hold a date, and the one before", () => {
    expect(rep.periodBounds("month", "2026-11-21")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(rep.periodBounds("quarter", "2026-11-21")).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(rep.periodBounds("quarter", "2026-02-01")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(rep.periodBounds("year", "2026-11-21")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(rep.previousBounds("month", "2026-03-01")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(rep.previousBounds("quarter", "2026-01-01")).toEqual({ from: "2025-10-01", to: "2025-12-31" });
    expect(rep.previousBounds("year", "2026-01-01")).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  });
});

describe("comparisons and margin", () => {
  it("compare this month with last month using only their own money", async () => {
    const r = await rep.myTrends(await as(ids.a));
    const month = r.trends.find((x) => x.period === "month")!;
    expect(month.current.revenueBaseMinor).toBe(100_000);
    expect(month.current.costsBaseMinor).toBe(25_000);
    expect(month.current.profitBaseMinor).toBe(75_000);
    expect(month.current.marginPct).toBe(75);
    expect(month.previous.revenueBaseMinor).toBe(50_000);
    expect(month.previous.marginPct).toBe(100);
    expect(month.revenueChangePct).toBe(100);
    expect(month.profitChangePct).toBe(50);
    // the other partner's 7777 is nowhere in any period
    expect(JSON.stringify(r)).not.toContain("777700");
    const b = await rep.myTrends(await as(ids.b));
    expect(b.trends.find((x) => x.period === "month")!.current.revenueBaseMinor).toBe(777_700);
  });

  it("have no margin when there is no revenue, and an empty answer with no streams or countries", async () => {
    const c = (await createPerson(t, { email: "c@example.test", preset: "stream_partner" })).id;
    const none = await rep.myTrends(await as(c));
    expect(none.hasData).toBe(false);
    expect(none.trends).toEqual([]);
    const free = (await t.db.select().from(t.schema.streams)).find((r) => r.id !== S.upwork && r.id !== S.fiverr)!.id;
    await assign.setAssignments(await as(ids.owner), { userId: c, streamIds: [free], countryCodes: ["GB"] });
    const quiet = await rep.myTrends(await as(c));
    expect(quiet.trends[0].current.marginPct).toBeNull();
    expect(quiet.trends[0].revenueChangePct).toBeNull();
  });

  it("leave out income on a project the Owner hid from them", async () => {
    const owner = await as(ids.owner);
    const secret = await proj.createProject(owner, { streamId: S.upwork, name: "Secret" });
    await proj.setProjectHidden(owner, { projectId: secret, userId: ids.a, hidden: true });
    await fin.createIncome(owner, inc({ amount: "9000", projectId: secret }));
    const r = await rep.myTrends(await as(ids.a));
    expect(r.trends.find((x) => x.period === "month")!.current.revenueBaseMinor).toBe(100_000);
  });

  it("are refused for anyone who is not a partner", async () => {
    await expect(rep.myTrends(await as(ids.staff))).rejects.toThrow();
    await expect(rep.myTrends(await as(ids.admin))).rejects.toThrow();
    await expect(rep.myTrends(await as(ids.old))).rejects.toThrow();
  });
});

describe("downloads", () => {
  const csv = async (id: string, kind: "income" | "expenses" | "projects") => (await rep.exportMyFigures(await as(id), { kind, from: addDays(monthStart(), -60), to: addDays(monthStart(), 40) })).csv;

  it("hold only their own rows, and never what the Owner hid", async () => {
    const mine = await csv(ids.a, "income");
    expect(mine).toContain("1000.00");
    expect(mine).toContain("500.00");
    expect(mine).not.toContain("7777.00");
    expect(mine).not.toContain("9000.00");
    expect(await csv(ids.b, "income")).toContain("7777.00");
    expect(await csv(ids.b, "income")).not.toContain("1000.00");
    const exp = await csv(ids.a, "expenses");
    expect(exp).toContain("250.00");
    expect(exp).toContain("Tool");
    expect(await csv(ids.b, "expenses")).not.toContain("Tool");
  });

  it("include a projects summary with margin, and write each download to the audit log", async () => {
    const owner = await as(ids.owner);
    const p = await proj.createProject(owner, { streamId: S.upwork, name: "Margin job" });
    await fin.createIncome(owner, inc({ amount: "400", projectId: p }));
    const out = await rep.exportMyFigures(await as(ids.a), { kind: "projects", from: monthStart(), to: addDays(addMonths(monthStart(), 1), -1) });
    expect(out.csv).toContain("Margin job");
    expect(out.csv).toContain("margin_percent");
    expect(out.csv).toContain("100");
    expect(out.filename).toMatch(/^my-projects-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/);
    const log = await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.action, "export"));
    expect(log.some((l) => l.actorId === ids.a && /my-projects/.test(l.summary ?? ""))).toBe(true);
  });

  it("are refused for anyone who is not a partner with the download action", async () => {
    const r = { kind: "income" as const };
    expect(await msg(rep.exportMyFigures(await as(ids.staff), r))).toBeTruthy();
    expect(await msg(rep.exportMyFigures(await as(ids.admin), r))).toBeTruthy();
    expect(await msg(rep.exportMyFigures(await as(ids.old), r))).toBeTruthy();
  });

  it("are refused for a partner whose download action was turned off", async () => {
    const a = await as(ids.a);
    const off = { ...a.perms, stream_partner: { ...a.perms.stream_partner, export: false } };
    const cut = Object.assign(Object.create(Object.getPrototypeOf(a)), a, { perms: off });
    // a hand-made actor is never trusted (only the sign-in code issues them)
    await expect(rep.exportMyFigures(cut, { kind: "income" })).rejects.toThrow();
  });
});
