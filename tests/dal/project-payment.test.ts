import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayIn } from "@/lib/dates";
import { actorFor, createPerson, setupTestDatabase } from "./db";

/** "Payment received" on a project turns its price into paid income, once, inside the caller's own scope. */
let t: Awaited<ReturnType<typeof setupTestDatabase>>;
let pp: typeof import("@/lib/dal/partner-projects");
let pay: typeof import("@/lib/dal/project-payment");
let ids: Record<"owner" | "a" | "b", string>;
let S: Record<"upwork" | "fiverr", number>;
const today = todayIn("Australia/Sydney");

const as = (id: string) => actorFor(t, id);
const entries = (projectId: string) => t.db.select().from(t.schema.incomeEntries).where(eq(t.schema.incomeEntries.projectId, projectId));

beforeAll(async () => {
  t = await setupTestDatabase();
  pp = await import("@/lib/dal/partner-projects");
  pay = await import("@/lib/dal/project-payment");
  const fx = await import("@/lib/dal/exchange-rates");
  const assign = await import("@/lib/dal/assignments");
  ids = {
    owner: (await createPerson(t, { email: "owner@example.test", preset: "admin", totp: true })).id,
    a: (await createPerson(t, { email: "a@example.test", preset: "stream_partner" })).id,
    b: (await createPerson(t, { email: "b@example.test", preset: "stream_partner" })).id,
  };
  await t.db.update(t.schema.users).set({ isOwner: true }).where(eq(t.schema.users.id, ids.owner));
  const rows = await t.db.select().from(t.schema.streams);
  S = { upwork: rows.find((r) => r.name === "Upwork")!.id, fiverr: rows.find((r) => r.name === "Fiverr")!.id };
  const owner = await as(ids.owner);
  await fx.setCompanyRate(owner, "USD", "1.5");
  await assign.setAssignments(owner, { userId: ids.a, streamIds: [S.upwork], countryCodes: ["GB"] });
  await assign.setAssignments(owner, { userId: ids.b, streamIds: [S.fiverr], countryCodes: ["AU"] });
});
afterAll(() => t?.cleanup());

const project = async (name: string, over: Record<string, unknown> = {}) =>
  pp.createMyProject(await as(ids.a), { streamId: S.upwork, name, clientName: "Ian", price: "560", priceCurrency: "USD", feePlatform: "56", ...over });

describe("payment received on a project", () => {
  it("adds paid income at the company rate with fees in proportion, in parts, and never more than is owed", async () => {
    const a = await as(ids.a);
    const id = await project("Parts");
    expect((await pay.paymentChoices(a, [id])).due[id]).toEqual({ add: { currency: "USD", remainingMinor: 56_000 }, reason: null, entries: [] });
    await pay.recordProjectPayment(a, id, { amount: "280", date: today, countryCode: "GB" });
    expect((await entries(id))[0]).toMatchObject({ status: "paid", currency: "USD", amountMinor: 28_000, amountBaseMinor: 42_000, deductionsMinor: 2_800, client: "Ian" });
    expect((await pp.myProjects(a)).find((p) => p.id === id)?.receivedBaseMinor).toBe(42_000);
    await expect(pay.recordProjectPayment(a, id, { amount: "300", date: today, countryCode: "GB" })).rejects.toThrow(/still owed/);
    await pay.recordProjectPayment(a, id, { amount: "280", date: today, countryCode: "GB" });
    expect((await pay.paymentChoices(a, [id])).due[id]).toMatchObject({ add: null, reason: "Paid in full." });
    await expect(pay.recordProjectPayment(a, id, { amount: "1", date: today, countryCode: "GB" })).rejects.toThrow(/Paid in full/);
  });

  it("refuses a missing price or rate, a future date, another country and another partner", async () => {
    const a = await as(ids.a);
    const bare = await project("No price", { price: "", priceCurrency: "USD", feePlatform: "" });
    const noRate = await project("No rate", { priceCurrency: "PKR", feePlatform: "" });
    const id = await project("Guarded");
    await expect(pay.recordProjectPayment(a, bare, { amount: "1", date: today, countryCode: "GB" })).rejects.toThrow(/price/);
    await expect(pay.recordProjectPayment(a, noRate, { amount: "1", date: today, countryCode: "GB" })).rejects.toThrow(/exchange rate/);
    await expect(pay.recordProjectPayment(a, id, { amount: "1", date: "2999-01-01", countryCode: "GB" })).rejects.toThrow(/earlier date/);
    await expect(pay.recordProjectPayment(a, id, { amount: "1", date: today, countryCode: "AU" })).rejects.toThrow();
    await expect(pay.recordProjectPayment(await as(ids.b), id, { amount: "1", date: today, countryCode: "AU" })).rejects.toThrow("That no longer exists.");
    expect((await pay.paymentChoices(await as(ids.b), [id])).due).toEqual({});
    expect(await entries(id)).toHaveLength(0);
  });

  it("can be saved as due, then switched to paid and back, without being counted twice", async () => {
    const a = await as(ids.a);
    const id = await project("Due first");
    const entry = await pay.recordProjectPayment(a, id, { amount: "560", date: "2999-01-01", countryCode: "GB", status: "pending" });
    expect((await entries(id))[0]).toMatchObject({ status: "pending", deductionsMinor: 5_600 });
    expect((await pay.paymentChoices(a, [id])).due[id]).toMatchObject({ add: null, entries: [{ id: entry, paid: false, amountMinor: 56_000 }] });
    expect((await pp.myProjects(a)).find((p) => p.id === id)?.receivedBaseMinor).toBe(0);
    await expect(pay.setProjectPaymentStatus(await as(ids.b), id, entry, true)).rejects.toThrow("That no longer exists.");
    await pay.setProjectPaymentStatus(a, id, entry, true);
    expect((await entries(id))[0]).toMatchObject({ status: "paid", entryDate: today, amountMinor: 56_000, deductionsMinor: 5_600, client: "Ian" });
    await pay.setProjectPaymentStatus(a, id, entry, false);
    expect((await entries(id))[0]).toMatchObject({ status: "pending" });
    await pay.setProjectPaymentStatus(await as(ids.owner), id, entry, true);
    expect((await entries(id))[0]).toMatchObject({ status: "paid" });
    // the partner can't change an entry once it is only an admin's to change
    const mine = await project("Owner entered");
    const theirs = await pay.recordProjectPayment(await as(ids.owner), mine, { amount: "10", date: today, countryCode: "GB" });
    await expect(pay.setProjectPaymentStatus(a, mine, theirs, false)).rejects.toThrow(/admin/);
  });

  it("lets the Owner record one too", async () => {
    const id = await project("By owner");
    await pay.recordProjectPayment(await as(ids.owner), id, { amount: "560", date: today, countryCode: "GB" });
    expect((await entries(id))[0]).toMatchObject({ status: "paid", amountMinor: 56_000, deductionsMinor: 5_600 });
  });
});
