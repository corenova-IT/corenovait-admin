import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actorFor, createPerson, setupTestDatabase } from "./db";

/**
 * A Partner's outreach (marketing activities in their own streams) and the "My streams" page data: only their own
 * streams and rows, always logged as themselves, never in a campaign, no delete, and nothing about anyone else.
 */
let t: Awaited<ReturnType<typeof setupTestDatabase>>;
let mk: typeof import("@/lib/dal/partner-marketing");
let st: typeof import("@/lib/dal/partner-streams");
let fin: typeof import("@/lib/dal/finance");
let assign: typeof import("@/lib/dal/assignments");
let proj: typeof import("@/lib/dal/projects");
let pp: typeof import("@/lib/dal/partner-projects");
let ids: Record<"owner" | "admin" | "a" | "b" | "staff" | "old", string>;
let S: Record<"upwork" | "fiverr", number>;

const as = (id: string) => actorFor(t, id);
const msg = async (p: Promise<unknown>) => ((await p.then(() => null, (e: Error) => e)) as Error | null)?.message;
const row = async (id: string) => (await t.db.select().from(t.schema.marketingActivities).where(eq(t.schema.marketingActivities.id, id)))[0];
const when = () => new Date(Date.now() - 3_600_000).toISOString().slice(0, 16);
const base = (over: Record<string, unknown> = {}) => ({ streamId: S.upwork, occurredAt: when(), channel: "email" as const, outcome: "replied" as const, contactName: "Jo Client", contactCompany: "Acme", ...over });

beforeAll(async () => {
  t = await setupTestDatabase();
  mk = await import("@/lib/dal/partner-marketing");
  st = await import("@/lib/dal/partner-streams");
  fin = await import("@/lib/dal/finance");
  assign = await import("@/lib/dal/assignments");
  proj = await import("@/lib/dal/projects");
  pp = await import("@/lib/dal/partner-projects");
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
});
afterAll(() => t?.cleanup());

describe("a partner's own outreach", () => {
  it("is logged in their stream, as themselves, with no campaign, and shows in their list and numbers", async () => {
    const a = await as(ids.a);
    const id = await mk.createMyActivity(a, base());
    expect(await row(id)).toMatchObject({ streamId: S.upwork, ownerId: ids.a, createdBy: ids.a, campaignId: null, outcome: "replied" });
    const mine = await mk.myMarketing(a);
    expect(mine.rows.map((r) => r.id)).toContain(id);
    expect(mine.rows.find((r) => r.id === id)).toMatchObject({ streamName: "Upwork" });
    expect(mine.summary.touches).toBeGreaterThanOrEqual(1);
    expect(mine.summary.responded).toBeGreaterThanOrEqual(1);
    const log = await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.entityId, id));
    expect(log.some((l) => l.action === "create" && l.actorId === ids.a)).toBe(true);
  });

  it("never takes an owner or a campaign, even if the form sends one", async () => {
    const a = await as(ids.a);
    const camp = crypto.randomUUID();
    await t.db.insert(t.schema.campaigns).values({ id: camp, name: "Company campaign", channel: "email", status: "active", startDate: "2026-01-01", createdBy: ids.owner } as never);
    const id = await mk.createMyActivity(a, base({ ownerId: ids.admin, campaignId: camp }));
    expect(await row(id)).toMatchObject({ ownerId: ids.a, campaignId: null });
  });

  it("is refused in another partner's stream, and says the same as for something that does not exist", async () => {
    const a = await as(ids.a);
    expect(await msg(mk.createMyActivity(a, base({ streamId: S.fiverr })))).toBe("That no longer exists.");
    expect(await msg(mk.createMyActivity(a, base({ streamId: 99999 })))).toBe("That no longer exists.");
    expect(await msg(mk.createMyActivity(a, base({ streamId: "" })))).toBeTruthy();
  });

  it("keeps its checks: a time in the future and a deal value on anything but a won deal", async () => {
    const a = await as(ids.a);
    const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 16);
    expect(await msg(mk.createMyActivity(a, base({ occurredAt: future })))).toMatch(/future/);
    const id = await mk.createMyActivity(a, base({ outcome: "deal_won", dealValue: "1200", dealCurrency: "AUD", dealFxRate: "1" }));
    expect(await row(id)).toMatchObject({ dealValueMinor: 120_000, dealCurrency: "AUD" });
    const ignored = await mk.createMyActivity(a, base({ outcome: "replied", dealValue: "50" }));
    expect((await row(ignored)).dealValueMinor).toBeNull();
    expect((await mk.myMarketing(a)).summary.won).toBeGreaterThanOrEqual(1);
  });

  it("can be corrected by the partner who logged it, logged with before and after", async () => {
    const a = await as(ids.a);
    const id = await mk.createMyActivity(a, base());
    await mk.updateMyActivity(a, id, base({ outcome: "meeting", contactName: "Jo C." }));
    expect(await row(id)).toMatchObject({ outcome: "meeting", contactName: "Jo C.", ownerId: ids.a });
    const log = (await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.entityId, id))).find((l) => l.action === "update");
    expect(log).toBeTruthy();
  });

  it("cannot be changed by another partner or moved into their stream, and an admin's entry is not theirs", async () => {
    const a = await as(ids.a);
    const id = await mk.createMyActivity(a, base());
    expect(await msg(mk.updateMyActivity(await as(ids.b), id, base({ streamId: S.fiverr })))).toBe("That no longer exists.");
    expect(await msg(mk.updateMyActivity(a, id, base({ streamId: S.fiverr })))).toBe("That no longer exists.");
    const adminRow = crypto.randomUUID();
    await t.db.insert(t.schema.marketingActivities).values({ id: adminRow, occurredAt: new Date(), channel: "email", contactName: "Admin lead", contactCompany: "", outcome: "no_response", ownerId: ids.admin, createdBy: ids.admin, streamId: S.upwork } as never);
    expect((await mk.myMarketing(a)).rows.map((r) => r.id)).not.toContain(adminRow);
    expect(await msg(mk.updateMyActivity(a, adminRow, base()))).toBe("That no longer exists.");
  });

  it("is invisible to every other partner", async () => {
    const a = await as(ids.a);
    const id = await mk.createMyActivity(a, base({ contactName: "Secret Contact" }));
    const b = await mk.myMarketing(await as(ids.b));
    expect(b.rows.map((r) => r.id)).not.toContain(id);
    expect(JSON.stringify(b)).not.toContain("Secret Contact");
  });

  it("is refused for anyone who is not a partner", async () => {
    for (const who of [ids.staff, ids.admin, ids.owner, ids.old]) {
      await expect(mk.myMarketing(await as(who))).rejects.toThrow();
      await expect(mk.createMyActivity(await as(who), base())).rejects.toThrow();
    }
  });

  it("gives a partner with no stream or country nothing", async () => {
    const c = (await createPerson(t, { email: "c@example.test", preset: "stream_partner" })).id;
    await expect(mk.createMyActivity(await as(c), base())).rejects.toThrow();
    expect((await mk.myMarketing(await as(c))).rows).toEqual([]);
  });
});

describe("my streams", () => {
  it("lists only their streams and countries, with their own figures and projects", async () => {
    const owner = await as(ids.owner);
    const a = await as(ids.a);
    await fin.createIncome(owner, { entryDate: new Date().toISOString().slice(0, 10), streamId: S.upwork, countryCode: "GB", client: "C", amount: "500", currency: "AUD", fxRate: "1", status: "paid" });
    await fin.createIncome(owner, { entryDate: new Date().toISOString().slice(0, 10), streamId: S.fiverr, countryCode: "AU", client: "Other", amount: "7777", currency: "AUD", fxRate: "1", status: "paid" });
    const mine = await pp.createMyProject(a, { streamId: S.upwork, name: "My job" });
    await pp.createMyProject(await as(ids.b), { streamId: S.fiverr, name: "Their job" });
    const hidden = await proj.createProject(owner, { streamId: S.upwork, name: "Hidden job" });
    await proj.setProjectHidden(owner, { projectId: hidden, userId: ids.a, hidden: true });

    const d = await st.myStreams(a);
    expect(d.hasData).toBe(true);
    expect(d.streams.map((s) => s.name)).toEqual(["Upwork"]);
    expect(d.countries.map((c) => c.code)).toEqual(["GB"]);
    expect(d.streams[0].figures?.revenueTotalBaseMinor).toBe(50_000);
    expect(d.streams[0].projects.map((p) => p.id)).toEqual([mine]);
    const text = JSON.stringify(d);
    expect(text).not.toContain("777700");
    expect(text).not.toContain("Their job");
    expect(text).not.toContain("Hidden job");
  });

  it("is empty for a partner with nothing assigned, and refused for anyone who is not a partner", async () => {
    const c = (await createPerson(t, { email: "d@example.test", preset: "stream_partner" })).id;
    const d = await st.myStreams(await as(c));
    expect(d.hasData).toBe(false);
    expect(d.streams).toEqual([]);
    for (const who of [ids.staff, ids.admin, ids.owner, ids.old]) await expect(st.myStreams(await as(who))).rejects.toThrow();
  });
});
