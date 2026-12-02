import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayIn } from "@/lib/dates";
import { actorFor, createPerson, setupTestDatabase } from "./db";

/**
 * Project details (client, website, what was done, status, price, typed-in names) and the private "add your own" lists.
 */
let t: Awaited<ReturnType<typeof setupTestDatabase>>;
let pp: typeof import("@/lib/dal/partner-projects");
let info: typeof import("@/lib/dal/project-info");
let inc: typeof import("@/lib/dal/partner-income");
let pw: typeof import("@/lib/dal/partner-writes");
let assign: typeof import("@/lib/dal/assignments");
let own: typeof import("@/lib/dal/projects");
let ids: Record<"owner" | "a" | "b" | "staff", string>;
let S: Record<"upwork" | "fiverr", number>;

const as = (id: string) => actorFor(t, id);
const msg = async (p: Promise<unknown>) => ((await p.then(() => null, (e: Error) => e)) as Error | null)?.message;
const row = async (id: string) => (await t.db.select().from(t.schema.projects).where(eq(t.schema.projects.id, id)))[0];

beforeAll(async () => {
  t = await setupTestDatabase();
  pp = await import("@/lib/dal/partner-projects");
  info = await import("@/lib/dal/project-info");
  inc = await import("@/lib/dal/partner-income");
  pw = await import("@/lib/dal/partner-writes");
  assign = await import("@/lib/dal/assignments");
  own = await import("@/lib/dal/projects");
  ids = {
    owner: (await createPerson(t, { email: "owner@example.test", preset: "admin", totp: true })).id,
    a: (await createPerson(t, { email: "a@example.test", preset: "stream_partner" })).id,
    b: (await createPerson(t, { email: "b@example.test", preset: "stream_partner" })).id,
    staff: (await createPerson(t, { email: "staff@example.test" })).id,
  };
  await t.db.update(t.schema.users).set({ isOwner: true }).where(eq(t.schema.users.id, ids.owner));
  const rows = await t.db.select().from(t.schema.streams);
  S = { upwork: rows.find((r) => r.name === "Upwork")!.id, fiverr: rows.find((r) => r.name === "Fiverr")!.id };
  const owner = await as(ids.owner);
  await assign.setAssignments(owner, { userId: ids.a, streamIds: [S.upwork], countryCodes: ["GB"] });
  await assign.setAssignments(owner, { userId: ids.b, streamIds: [S.fiverr], countryCodes: ["AU"] });
});
afterAll(() => t?.cleanup());

const full = (over: Record<string, unknown> = {}) => ({
  streamId: S.upwork,
  name: "Acme site",
  clientName: "Acme Ltd",
  websiteUrl: "acme.example.com",
  workNotes: "Built a Shopify store with a custom theme.",
  status: "ongoing",
  price: "2400",
  priceCurrency: "USD",
  priceFxRate: "1.5",
  streamLabel: "Upwork team",
  kindLabel: "Shopify theme",
  ...over,
});

describe("project details", () => {
  it("are saved with the project, the website gets https://, and the price is kept in its own currency", async () => {
    const a = await as(ids.a);
    const id = await pp.createMyProject(a, full());
    expect(await row(id)).toMatchObject({ clientName: "Acme Ltd", websiteUrl: "https://acme.example.com/", status: "ongoing", priceMinor: 240_000, priceCurrency: "USD", streamLabel: "Upwork team", kindLabel: "Shopify theme" });
    expect((await row(id)).workNotes).toContain("Shopify store");
    const mine = (await pp.myProjects(a)).find((p) => p.id === id)!;
    expect(mine).toMatchObject({ clientName: "Acme Ltd", priceMinor: 240_000, priceCurrency: "USD", priceBaseMinor: 360_000, receivedBaseMinor: 0 });
  });

  it("refuse a bad website, a bad status, and a price in another currency with no real rate", async () => {
    const a = await as(ids.a);
    expect(await msg(pp.createMyProject(a, full({ name: "x1", websiteUrl: "javascript:alert(1)" })))).toMatch(/http/);
    expect(await msg(pp.createMyProject(a, full({ name: "x2", websiteUrl: "not a link" })))).toMatch(/website/i);
    expect(await msg(pp.createMyProject(a, full({ name: "x3", status: "done" })))).toMatch(/Ongoing/);
    expect(await msg(pp.createMyProject(a, full({ name: "x4", priceFxRate: "1" })))).toMatch(/exchange rate/);
    expect(await msg(pp.createMyProject(a, full({ name: "x5", priceFxRate: "" })))).toMatch(/exchange rate/);
    expect(await msg(pp.createMyProject(a, full({ name: "x6", price: "-5" })))).toBeTruthy();
  });

  it("take only a stream and a name to start with, and can be filled in later", async () => {
    const a = await as(ids.a);
    const id = await pp.createMyProject(a, { streamId: S.upwork, name: "Bare" });
    expect(await row(id)).toMatchObject({ clientName: null, websiteUrl: null, status: "ongoing", priceMinor: null });
    await pp.setMyProjectInfo(a, id, { clientName: "Later Co", status: "completed", price: "100", priceCurrency: "AUD", workNotes: "Done." });
    expect(await row(id)).toMatchObject({ clientName: "Later Co", status: "completed", priceMinor: 10_000, priceCurrency: "AUD" });
    const log = (await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.entityId, id))).find((l) => l.action === "update");
    expect(log).toBeTruthy();
  });

  it("can only be changed by the partner who owns the project", async () => {
    const id = await pp.createMyProject(await as(ids.a), { streamId: S.upwork, name: "Mine only" });
    expect(await msg(pp.setMyProjectInfo(await as(ids.b), id, { clientName: "Hijack" }))).toBe("That no longer exists.");
    await expect(pp.setMyProjectInfo(await as(ids.staff), id, { clientName: "Hijack" })).rejects.toThrow();
    expect((await row(id)).clientName).toBeNull();
  });

  it("let the lead be a typed name instead of a user, and keep it", async () => {
    const a = await as(ids.a);
    const id = await pp.createMyProject(a, { streamId: S.upwork, name: "Lead typed", leadUserId: null, leadName: "Sam Outsider" });
    expect(await row(id)).toMatchObject({ leadUserId: null, leadName: "Sam Outsider" });
    expect((await pp.myProjects(a)).find((p) => p.id === id)?.leadName).toBe("Sam Outsider");
    await pp.setMyProjectDetails(a, id, { leadUserId: null });
    expect(await row(id)).toMatchObject({ leadUserId: ids.a, leadName: null });
  });

  it("show received and still to receive from the income entered on the project", async () => {
    const a = await as(ids.a);
    const id = await pp.createMyProject(a, { streamId: S.upwork, name: "Paid in parts", price: "1000", priceCurrency: "AUD" });
    await inc.createMyIncome(a, { entryDate: todayIn("Australia/Sydney"), streamId: S.upwork, countryCode: "GB", client: "C", amount: "400", currency: "AUD", fxRate: "1", status: "paid", projectId: id });
    await inc.createMyIncome(a, { entryDate: todayIn("Australia/Sydney"), streamId: S.upwork, countryCode: "GB", client: "C", amount: "300", currency: "AUD", fxRate: "1", status: "pending", projectId: id });
    const p = (await pp.myProjects(a)).find((x) => x.id === id)!;
    expect(p.priceBaseMinor).toBe(100_000);
    expect(p.receivedBaseMinor).toBe(40_000);
  });
});

describe("saved options", () => {
  it("remember what was typed, only for that person", async () => {
    const a = await as(ids.a);
    await pp.createMyProject(a, full({ name: "Remember me", clientName: "Remembered Client" }));
    const mineA = await info.myAllOptions(a);
    expect(mineA.client_name.map((o) => o.value)).toContain("Remembered Client");
    expect(mineA.stream_label.map((o) => o.value)).toContain("Upwork team");
    expect(mineA.kind_label.map((o) => o.value)).toContain("Shopify theme");
    const mineB = await info.myAllOptions(await as(ids.b));
    expect(JSON.stringify(mineB)).not.toContain("Remembered Client");
  });

  it("can be added directly, removed from the list (hidden, never deleted), and come back when typed again", async () => {
    const a = await as(ids.a);
    await info.addMyOption(a, "client_name", "Manual Client");
    const found = (await info.myOptions(a, "client_name")).find((o) => o.value === "Manual Client")!;
    expect(found).toBeTruthy();
    await info.archiveMyOption(a, found.id);
    expect((await info.myOptions(a, "client_name")).map((o) => o.value)).not.toContain("Manual Client");
    const stored = await t.db.select().from(t.schema.savedOptions).where(eq(t.schema.savedOptions.id, found.id));
    expect(stored.length).toBe(1);
    expect(stored[0].archivedAt).not.toBeNull();
    await info.addMyOption(a, "client_name", "Manual Client");
    expect((await info.myOptions(a, "client_name")).map((o) => o.value)).toContain("Manual Client");
  });

  it("cannot be removed by someone else, and the same name twice is one entry", async () => {
    const a = await as(ids.a);
    await info.addMyOption(a, "lead_name", "Twin");
    await info.addMyOption(a, "lead_name", "Twin");
    const list = (await info.myOptions(a, "lead_name")).filter((o) => o.value === "Twin");
    expect(list.length).toBe(1);
    expect(await msg(info.archiveMyOption(await as(ids.b), list[0].id))).toMatch(/no longer exists/);
    expect((await info.myOptions(a, "lead_name")).map((o) => o.value)).toContain("Twin");
  });

  it("keep the project's own value when the option is removed from the list", async () => {
    const a = await as(ids.a);
    const id = await pp.createMyProject(a, full({ name: "Keeps value", clientName: "Gone Later" }));
    const opt = (await info.myOptions(a, "client_name")).find((o) => o.value === "Gone Later")!;
    await info.archiveMyOption(a, opt.id);
    expect((await row(id)).clientName).toBe("Gone Later");
  });
});

describe("exchange rates typed before", () => {
  it("come back as the suggested rate for that currency, newest first, never a rate of 1", async () => {
    const a = await as(ids.a);
    await pw.createMyExpense(a, { expenseDate: todayIn("Australia/Sydney"), category: "Software", vendor: "V", description: "d", amount: "24000", currency: "PKR", fxRate: "0.0054", streamId: S.upwork, countryCode: "GB" });
    const c = await pw.myFormChoices(a);
    expect(c.rates?.PKR).toBe("0.0054");
    expect(c.rates?.USD).toBe("1.5");
    expect(c.rates?.AUD).toBeUndefined();
    const other = await pw.myFormChoices(await as(ids.b));
    expect(other.rates?.PKR).toBeUndefined();
  });
});

describe("the Owner's projects carry the same details", () => {
  it("are created and edited by the Owner with the same checks, and logged", async () => {
    const owner = await as(ids.owner);
    const id = await own.createProject(owner, { streamId: S.fiverr, name: "Owner job", clientName: "Big Co", websiteUrl: "https://big.example.com", status: "completed", price: "5000", priceCurrency: "GBP", priceFxRate: "1.9", workNotes: "Rebuilt the checkout.", kindLabel: "Checkout", leadName: "Dana" });
    expect(await row(id)).toMatchObject({ clientName: "Big Co", status: "completed", priceMinor: 500_000, priceCurrency: "GBP", leadName: "Dana", kindLabel: "Checkout" });
    expect(await msg(own.createProject(owner, { streamId: S.fiverr, name: "Bad price", price: "10", priceCurrency: "GBP", priceFxRate: "1" }))).toMatch(/exchange rate/);
    await own.setProjectInfo(owner, id, { clientName: "Bigger Co", status: "ongoing", workNotes: "Rebuilt the checkout and the cart." });
    expect(await row(id)).toMatchObject({ clientName: "Bigger Co", status: "ongoing", priceMinor: null });
    const log = (await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.entityId, id))).find((l) => l.action === "update");
    expect(log).toBeTruthy();
    expect((await info.myAllOptions(owner)).client_name.map((o) => o.value)).toEqual(expect.arrayContaining(["Big Co", "Bigger Co"]));
  });

  it("cannot be changed by a partner or anyone who is not the Owner", async () => {
    const id = await own.createProject(await as(ids.owner), { streamId: S.fiverr, name: "Owner only" });
    await expect(own.setProjectInfo(await as(ids.a), id, { clientName: "Nope" })).rejects.toThrow();
    await expect(own.setProjectInfo(await as(ids.staff), id, { clientName: "Nope" })).rejects.toThrow();
    expect((await row(id)).clientName).toBeNull();
  });
});
