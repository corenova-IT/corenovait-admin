import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayIn } from "@/lib/dates";
import { actorFor, createPerson, setupTestDatabase } from "./db";

/**
 * The three dashboard graphs: only the partner's own streams and countries, paid income only, nothing of another
 * partner, a project the Owner hid, another country of the same stream, or a company-wide cost.
 */
let t: Awaited<ReturnType<typeof setupTestDatabase>>;
let charts: typeof import("@/lib/dal/partner-charts");
let fin: typeof import("@/lib/dal/finance");
let assign: typeof import("@/lib/dal/assignments");
let proj: typeof import("@/lib/dal/projects");
let pp: typeof import("@/lib/dal/partner-projects");
let ids: Record<"owner" | "a" | "b" | "staff" | "empty", string>;
let S: Record<"upwork" | "fiverr", number>;

const as = (id: string) => actorFor(t, id);
const today = () => todayIn("Australia/Sydney");

beforeAll(async () => {
  t = await setupTestDatabase();
  charts = await import("@/lib/dal/partner-charts");
  fin = await import("@/lib/dal/finance");
  assign = await import("@/lib/dal/assignments");
  proj = await import("@/lib/dal/projects");
  pp = await import("@/lib/dal/partner-projects");
  ids = {
    owner: (await createPerson(t, { email: "owner@example.test", preset: "admin", totp: true })).id,
    a: (await createPerson(t, { email: "a@example.test", preset: "stream_partner" })).id,
    b: (await createPerson(t, { email: "b@example.test", preset: "stream_partner" })).id,
    staff: (await createPerson(t, { email: "staff@example.test" })).id,
    empty: (await createPerson(t, { email: "empty@example.test", preset: "stream_partner" })).id,
  };
  await t.db.update(t.schema.users).set({ isOwner: true }).where(eq(t.schema.users.id, ids.owner));
  const rows = await t.db.select().from(t.schema.streams);
  S = { upwork: rows.find((r) => r.name === "Upwork")!.id, fiverr: rows.find((r) => r.name === "Fiverr")!.id };
  const owner = await as(ids.owner);
  await assign.setAssignments(owner, { userId: ids.a, streamIds: [S.upwork], countryCodes: ["GB"] });
  await assign.setAssignments(owner, { userId: ids.b, streamIds: [S.fiverr], countryCodes: ["AU", "GB"] });
  const mine = await pp.createMyProject(await as(ids.a), { streamId: S.upwork, name: "Mine" });
  const hidden = await proj.createProject(owner, { streamId: S.upwork, name: "Secret" });
  await proj.setProjectHidden(owner, { projectId: hidden, userId: ids.a, hidden: true });
  const inc = (over: Record<string, unknown>) => ({ entryDate: today(), streamId: S.upwork, countryCode: "GB", client: "C", amount: "1000", currency: "AUD", fxRate: "1", status: "paid" as const, ...over });
  await fin.createIncome(owner, inc({ projectId: mine }));
  await fin.createIncome(owner, inc({ projectId: mine, amount: "500", currency: "GBP", fxRate: "2" })); // 1000 AUD
  await fin.createIncome(owner, inc({ projectId: mine, amount: "300", status: "pending" })); // not paid
  await fin.createIncome(owner, inc({ projectId: hidden, amount: "7000" })); // hidden from partner a
  await fin.createIncome(owner, inc({ countryCode: "AU", amount: "9000" })); // same stream, a country partner a doesn't have
  await fin.createIncome(owner, inc({ streamId: S.fiverr, countryCode: "AU", amount: "5000" })); // partner b's
  const exp = (over: Record<string, unknown>) => ({ expenseDate: today(), category: "Software", vendor: "V", amount: "400", currency: "AUD", fxRate: "1", streamId: S.upwork, countryCode: "GB", ...over });
  await fin.createExpense(owner, exp({})); // partner a's cost
  await fin.createExpense(owner, exp({ streamId: S.fiverr, countryCode: "AU", amount: "2500" })); // partner b's cost
});
afterAll(() => t?.cleanup());

describe("a partner's three graphs", () => {
  it("count only their own streams and countries, paid income, and their own costs", async () => {
    const c = await charts.myCharts(await as(ids.a));
    expect(c.hasData).toBe(true);
    expect(c.monthly).toHaveLength(12);
    const now = c.monthly[c.monthly.length - 1]!;
    expect(now).toMatchObject({ revenueBaseMinor: 200_000, expensesBaseMinor: 40_000, profitBaseMinor: 160_000 });
    expect(c.monthly.slice(0, -1).every((m) => m.revenueBaseMinor === 0 && m.expensesBaseMinor === 0)).toBe(true);
    expect(c.byStream).toEqual([{ id: S.upwork, name: "Upwork", totalBaseMinor: 200_000 }]);
    expect(c.byCountry.map((x) => [x.code, x.totalBaseMinor])).toEqual([["GB", 200_000]]);
    expect(c.countryCount).toBe(1);
    expect(c.expensesByCategory).toEqual([{ category: "Software", totalBaseMinor: 40_000 }]);
    expect(c.topClients).toEqual([{ client: "C", totalBaseMinor: 200_000 }]);
  });

  it("never carry another partner's rows, a hidden project's money or the company's totals", async () => {
    const c = await charts.myCharts(await as(ids.a));
    const text = JSON.stringify(c);
    for (const secret of ["Fiverr", "700000", "900000", "500000", "250000"]) expect(text).not.toContain(secret);
    expect(c.byCountry.some((x) => x.code === "AU")).toBe(false);
  });

  it("show a partner with two countries only their own, split by country", async () => {
    const c = await charts.myCharts(await as(ids.b));
    expect(c.countryCount).toBe(2);
    expect(c.byStream.map((x) => x.name)).toEqual(["Fiverr"]);
    expect(c.byCountry.map((x) => [x.code, x.totalBaseMinor])).toEqual([["AU", 500_000]]);
    expect(c.monthly[c.monthly.length - 1]).toMatchObject({ revenueBaseMinor: 500_000, expensesBaseMinor: 250_000 });
  });

  it("are empty for a partner with nothing assigned, and refused to staff", async () => {
    const e = await charts.myCharts(await as(ids.empty));
    expect(e).toMatchObject({ hasData: false, monthly: [], byStream: [], byCountry: [] });
    await expect(charts.myCharts(await as(ids.staff))).rejects.toThrow();
  });
});
