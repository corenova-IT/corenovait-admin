import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayIn } from "@/lib/dates";
import { actorFor, createPerson, setupTestDatabase } from "./db";

/**
 * A Partner's calendar: their own events only (nobody invited, nobody else's visible), plus deadlines,
 * subscription due dates and employee pay dates in their own streams and countries.
 */
let t: Awaited<ReturnType<typeof setupTestDatabase>>;
let cal: typeof import("@/lib/dal/partner-calendar");
let adminCal: typeof import("@/lib/dal/calendar");
let pw: typeof import("@/lib/dal/partner-writes");
let assign: typeof import("@/lib/dal/assignments");
let proj: typeof import("@/lib/dal/projects");
let ids: Record<"owner" | "admin" | "a" | "b" | "staff", string>;
let S: Record<"upwork" | "fiverr", number>;

const as = (id: string) => actorFor(t, id);
const today = () => todayIn("Australia/Sydney");
const msg = async (p: Promise<unknown>) => ((await p.then(() => null, (e: Error) => e)) as Error | null)?.message;
const range = () => ({ from: today().slice(0, 7) + "-01", to: today().slice(0, 7) + "-28" });
const day = () => today().slice(0, 7) + "-15";
const ev = (title: string, extra: Record<string, unknown> = {}) => ({ title, type: "meeting" as const, allDay: false, start: `${day()}T09:00`, end: `${day()}T10:00`, ...extra });
const titles = async (id: string) => {
  const r = range();
  return (await cal.myCalendar(await as(id), r.from, r.to)).items.map((i) => i.title);
};

beforeAll(async () => {
  t = await setupTestDatabase();
  cal = await import("@/lib/dal/partner-calendar");
  adminCal = await import("@/lib/dal/calendar");
  pw = await import("@/lib/dal/partner-writes");
  assign = await import("@/lib/dal/assignments");
  proj = await import("@/lib/dal/projects");
  ids = {
    owner: (await createPerson(t, { email: "owner@example.test", preset: "admin", totp: true })).id,
    admin: (await createPerson(t, { email: "admin@example.test", preset: "admin", totp: true })).id,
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

describe("a partner's own events", () => {
  it("are created, shown, changed, moved and deleted by that partner only", async () => {
    const a = await as(ids.a);
    const id = await cal.createMyEvent(a, ev("A: call with a client"));
    expect(await titles(ids.a)).toContain("A: call with a client");
    // another partner, staff, and an admin's own calendar never see it
    expect(await titles(ids.b)).not.toContain("A: call with a client");
    const r = range();
    expect(JSON.stringify((await adminCal.calendarItems(await as(ids.staff), r.from, r.to)).items)).not.toContain(id);
    expect(await msg(cal.updateMyEvent(await as(ids.b), id, ev("hijack")))).toMatch(/doesn't exist or isn't yours/);
    expect(await msg(cal.deleteMyEvent(await as(ids.b), id))).toMatch(/doesn't exist or isn't yours/);
    expect(await msg(cal.moveMyEvent(await as(ids.b), id, today()))).toMatch(/doesn't exist or isn't yours/);

    await cal.updateMyEvent(a, id, ev("A: call moved"));
    expect(await titles(ids.a)).toContain("A: call moved");
    await cal.moveMyEvent(a, id, day().slice(0, 7) + "-20");
    const moved = (await cal.myCalendar(a, r.from, r.to)).items.find((i) => i.id === id)!;
    expect(moved.date).toBe(day().slice(0, 7) + "-20");
    expect(moved.editable).toBe(true);
    await cal.deleteMyEvent(a, id);
    expect(await titles(ids.a)).not.toContain("A: call moved");
    const log = await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.entityId, id));
    expect(log.length).toBeGreaterThanOrEqual(3);
  });

  it("never carry invited people, even if the form sends some", async () => {
    const a = await as(ids.a);
    const id = await cal.createMyEvent(a, ev("A: solo", { attendeeIds: [ids.b, ids.admin] }));
    expect((await t.db.select().from(t.schema.eventAttendees).where(eq(t.schema.eventAttendees.eventId, id))).length).toBe(0);
    await cal.updateMyEvent(a, id, ev("A: solo", { attendeeIds: [ids.b] }));
    expect((await t.db.select().from(t.schema.eventAttendees).where(eq(t.schema.eventAttendees.eventId, id))).length).toBe(0);
  });

  it("do not show an event someone invited the partner to", async () => {
    const admin = await as(ids.admin);
    await adminCal.createEvent(admin, ev("Admin meeting", { attendeeIds: [ids.a] }));
    expect(await titles(ids.a)).not.toContain("Admin meeting");
  });

  it("can repeat, and one occurrence can be removed", async () => {
    const a = await as(ids.a);
    const id = await cal.createMyEvent(a, ev("A: weekly sync", { start: `${day().slice(0, 7)}-01T09:00`, end: `${day().slice(0, 7)}-01T09:30`, recurrence: "weekly" }));
    const r = range();
    const count = () => cal.myCalendar(a, r.from, r.to).then((d) => d.items.filter((i) => i.id === id).length);
    const before = await count();
    expect(before).toBeGreaterThanOrEqual(3);
    await cal.deleteMyEvent(a, id, { scope: "one", occurrence: `${day().slice(0, 7)}-08` });
    expect(await count()).toBe(before - 1);
  });

  it("are refused for anyone who is not a partner", async () => {
    const staff = await as(ids.staff);
    const admin = await as(ids.admin);
    const r = range();
    await expect(cal.myCalendar(staff, r.from, r.to)).rejects.toThrow();
    await expect(cal.createMyEvent(admin, ev("x"))).rejects.toThrow();
    await expect(cal.createMyEvent(await as(ids.owner), ev("x"))).rejects.toThrow();
  });

  it("keep a range limit", async () => {
    expect(await msg(cal.myCalendar(await as(ids.a), "2026-01-01", "2026-06-01"))).toMatch(/shorter/);
  });
});

describe("deadlines, due payments and employee pay in the partner's own streams", () => {
  it("show only what is in their streams and countries, and nothing the Owner hid", async () => {
    const a = await as(ids.a);
    const b = await as(ids.b);
    const owner = await as(ids.owner);
    await pw.createMyTask(a, { title: "A task due", streamId: S.upwork, dueDate: day() });
    await pw.createMyTask(b, { title: "B task due", streamId: S.fiverr, dueDate: day() });
    await pw.createMySubscription(a, { vendor: "A tool", category: "Software", amount: "10", currency: "AUD", fxRate: "1", billingCycle: "monthly", nextDueDate: day(), streamId: S.upwork, countryCode: "GB" });
    await pw.createMySubscription(b, { vendor: "B tool", category: "Software", amount: "10", currency: "AUD", fxRate: "1", billingCycle: "monthly", nextDueDate: day(), streamId: S.fiverr, countryCode: "AU" });
    const secret = await proj.createProject(owner, { streamId: S.upwork, name: "Secret" });
    await proj.setProjectHidden(owner, { projectId: secret, userId: ids.a, hidden: true });
    await t.db.insert(t.schema.tasks).values({ id: crypto.randomUUID(), title: "Hidden task", status: "todo", priority: "medium", dueDate: day(), streamId: S.upwork, projectId: secret, createdBy: ids.owner });
    // an archived task never shows
    await t.db.insert(t.schema.tasks).values({ id: crypto.randomUUID(), title: "Archived task", status: "todo", priority: "medium", dueDate: day(), streamId: S.upwork, createdBy: ids.owner, archivedAt: new Date() });

    const mine = await titles(ids.a);
    expect(mine).toContain("A task due");
    expect(mine).toContain("A tool");
    for (const other of ["B task due", "B tool", "Hidden task", "Archived task"]) expect(mine).not.toContain(other);
    const theirs = await titles(ids.b);
    expect(theirs).toContain("B task due");
    expect(theirs).toContain("B tool");
    expect(theirs).not.toContain("A task due");
    expect(theirs).not.toContain("A tool");
  });

  it("show a partner with no country nothing but their own events", async () => {
    const c = (await createPerson(t, { email: "c@example.test", preset: "stream_partner" })).id;
    const owner = await as(ids.owner);
    const free = (await t.db.select().from(t.schema.streams)).find((r) => r.id !== S.upwork && r.id !== S.fiverr)!.id;
    await assign.setAssignments(owner, { userId: c, streamIds: [free], countryCodes: [] });
    await cal.createMyEvent(await as(c), ev("C: own event"));
    expect(await titles(c)).toEqual(["C: own event"]);
  });
});
