import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayIn } from "@/lib/dates";
import { actorFor, createPerson, setupTestDatabase } from "./db";

/**
 * Income a Partner enters: only in their own streams and countries, never a representative or a share, never on a
 * project with revenue shares, only editable by them while nothing depends on it, invoices served to the right people.
 */
let t: Awaited<ReturnType<typeof setupTestDatabase>>;
let inc: typeof import("@/lib/dal/partner-income");
let fin: typeof import("@/lib/dal/finance");
let files: typeof import("@/lib/dal/files");
let assign: typeof import("@/lib/dal/assignments");
let proj: typeof import("@/lib/dal/projects");
let pp: typeof import("@/lib/dal/partner-projects");
let ids: Record<"owner" | "admin" | "a" | "b" | "staff", string>;
let S: Record<"upwork" | "fiverr", number>;
let rep: string;

const as = (id: string) => actorFor(t, id);
const today = () => todayIn("Australia/Sydney");
const msg = async (p: Promise<unknown>) => ((await p.then(() => null, (e: Error) => e)) as Error | null)?.message;
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("fake image body")]);
const row = async (id: string) => (await t.db.select().from(t.schema.incomeEntries).where(eq(t.schema.incomeEntries.id, id)))[0];
const base = (over: Record<string, unknown> = {}) => ({ entryDate: today(), streamId: S.upwork, countryCode: "GB", client: "Acme", description: "Site", amount: "800", currency: "AUD", fxRate: "1", status: "paid" as const, ...over });

beforeAll(async () => {
  t = await setupTestDatabase();
  inc = await import("@/lib/dal/partner-income");
  fin = await import("@/lib/dal/finance");
  files = await import("@/lib/dal/files");
  assign = await import("@/lib/dal/assignments");
  proj = await import("@/lib/dal/projects");
  pp = await import("@/lib/dal/partner-projects");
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
  rep = crypto.randomUUID();
  await t.db.insert(t.schema.representatives).values({ id: rep, name: "Rep One", commissionRate: "0.1000", createdBy: ids.owner } as never);
});
afterAll(() => t?.cleanup());

describe("a partner's own income", () => {
  it("is added in their stream and country, logged, and shows in their list and numbers", async () => {
    const a = await as(ids.a);
    const id = await inc.createMyIncome(a, base());
    const r = await row(id);
    expect(r).toMatchObject({ streamId: S.upwork, countryCode: "GB", createdBy: ids.a, representativeId: null, commissionRate: null, status: "paid" });
    expect((await inc.myIncome(a)).find((x) => x.id === id)).toMatchObject({ editable: true, streamName: "Upwork" });
    const log = await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.entityId, id));
    expect(log.some((l) => l.action === "create" && l.actorId === ids.a)).toBe(true);
    // the other partner and staff never see it
    expect((await inc.myIncome(await as(ids.b))).map((x) => x.id)).not.toContain(id);
    await expect(inc.myIncome(await as(ids.staff))).rejects.toThrow();
  });

  it("refuses another partner's stream or country, and says the same as for something that does not exist", async () => {
    const a = await as(ids.a);
    expect(await msg(inc.createMyIncome(a, base({ streamId: S.fiverr })))).toBe("That no longer exists.");
    expect(await msg(inc.createMyIncome(a, base({ countryCode: "AU" })))).toBe("That no longer exists.");
    expect(await msg(inc.createMyIncome(a, base({ streamId: 99999 })))).toBe("That no longer exists.");
  });

  it("never takes a representative, even if the form sends one", async () => {
    const a = await as(ids.a);
    const id = await inc.createMyIncome(a, base({ representativeId: rep }));
    expect(await row(id)).toMatchObject({ representativeId: null, commissionRate: null });
    await inc.updateMyIncome(a, id, base({ representativeId: rep, amount: "900" }));
    expect(await row(id)).toMatchObject({ representativeId: null, commissionRate: null, amountMinor: 90_000 });
  });

  it("goes on their own project, but not another partner's, a hidden one, or one with revenue shares", async () => {
    const a = await as(ids.a);
    const owner = await as(ids.owner);
    const mine = await pp.createMyProject(a, { streamId: S.upwork, name: "Mine" });
    const theirs = await pp.createMyProject(await as(ids.b), { streamId: S.fiverr, name: "Theirs" });
    const hidden = await proj.createProject(owner, { streamId: S.upwork, name: "Secret" });
    await proj.setProjectHidden(owner, { projectId: hidden, userId: ids.a, hidden: true });
    const shared = await proj.createProject(owner, { streamId: S.upwork, name: "Shared" });
    await proj.setProjectPartners(owner, shared, [{ representativeId: rep, percent: "20" }]);

    const id = await inc.createMyIncome(a, base({ projectId: mine }));
    expect((await row(id)).projectId).toBe(mine);
    expect(await msg(inc.createMyIncome(a, base({ projectId: theirs })))).toBe("That no longer exists.");
    expect(await msg(inc.createMyIncome(a, base({ projectId: hidden })))).toBe("That no longer exists.");
    expect(await msg(inc.createMyIncome(a, base({ projectId: shared })))).toMatch(/revenue shares set by an admin/);
    // and it never gains shares of its own
    expect((await t.db.select().from(t.schema.incomeShares).where(eq(t.schema.incomeShares.incomeEntryId, id))).length).toBe(0);
    // moving an existing entry onto a shared project is refused too
    expect(await msg(inc.updateMyIncome(a, id, base({ projectId: shared })))).toMatch(/revenue shares set by an admin/);
  });

  it("can be changed by the partner who entered it, logged with before and after", async () => {
    const a = await as(ids.a);
    const id = await inc.createMyIncome(a, base());
    await inc.updateMyIncome(a, id, base({ amount: "950", client: "Acme Ltd", status: "pending" }));
    expect(await row(id)).toMatchObject({ amountMinor: 95_000, client: "Acme Ltd", status: "pending" });
    const log = (await t.db.select().from(t.schema.auditLog).where(eq(t.schema.auditLog.entityId, id))).find((l) => l.action === "update");
    expect(log).toBeTruthy();
  });

  it("cannot be changed by another partner, and an admin's entry is read-only for the partner", async () => {
    const a = await as(ids.a);
    const id = await inc.createMyIncome(a, base());
    expect(await msg(inc.updateMyIncome(await as(ids.b), id, base({ streamId: S.fiverr, countryCode: "AU" })))).toBe("That no longer exists.");
    const adminEntry = await fin.createIncome(await as(ids.owner), base({ amount: "123" }));
    expect((await inc.myIncome(a)).find((x) => x.id === adminEntry)?.editable).toBe(false);
    expect(await msg(inc.updateMyIncome(a, adminEntry, base({ amount: "1" })))).toMatch(/only an admin can change it/);
    expect((await row(adminEntry)).amountMinor).toBe(12_300);
  });

  it("is locked once an admin puts revenue shares on it", async () => {
    const a = await as(ids.a);
    const id = await inc.createMyIncome(a, base());
    await t.db.insert(t.schema.incomeShares).values({ incomeEntryId: id, representativeId: rep, shareRate: "0.2000" } as never);
    expect((await inc.myIncome(a)).find((x) => x.id === id)?.editable).toBe(false);
    expect(await msg(inc.updateMyIncome(a, id, base({ amount: "1" })))).toMatch(/revenue shares/);
  });

  it("is refused for anyone who is not a partner", async () => {
    await expect(inc.createMyIncome(await as(ids.staff), base())).rejects.toThrow();
    await expect(inc.createMyIncome(await as(ids.admin), base())).rejects.toThrow();
    await expect(inc.createMyIncome(await as(ids.owner), base())).rejects.toThrow();
  });
});

describe("an invoice on a partner's income", () => {
  it("downloads for that partner and for admins, and for nobody else", async () => {
    const a = await as(ids.a);
    const id = await inc.createMyIncome(a, base(), { name: "inv.png", bytes: png });
    const fileId = (await row(id)).invoiceFileId!;
    expect(fileId).toBeTruthy();
    expect((await t.db.select().from(t.schema.files).where(eq(t.schema.files.id, fileId)))[0]).toMatchObject({ module: "stream_partner", entityType: "income_entries", entityId: id });
    expect(await files.getFileForDownload(a, fileId)).not.toBeNull();
    expect(await files.getFileForDownload(await as(ids.owner), fileId)).not.toBeNull();
    expect(await files.getFileForDownload(await as(ids.admin), fileId)).not.toBeNull();
    expect(await files.getFileForDownload(await as(ids.b), fileId)).toBeNull();
    expect(await files.getFileForDownload(await as(ids.staff), fileId)).toBeNull();
  });

  it("is hidden from an admin when the project is hidden from them, and from the partner when it is hidden from them", async () => {
    const a = await as(ids.a);
    const owner = await as(ids.owner);
    const p = await pp.createMyProject(a, { streamId: S.upwork, name: "Later hidden" });
    const id = await inc.createMyIncome(a, base({ projectId: p }), { name: "inv.png", bytes: png });
    const fileId = (await row(id)).invoiceFileId!;
    await proj.setProjectHidden(owner, { projectId: p, userId: ids.admin, hidden: true });
    expect(await files.getFileForDownload(await as(ids.admin), fileId)).toBeNull();
    await proj.setProjectHidden(owner, { projectId: p, userId: ids.a, hidden: true });
    expect(await files.getFileForDownload(a, fileId)).toBeNull();
    expect(await files.getFileForDownload(owner, fileId)).not.toBeNull();
  });

  it("refuses files that are not a PDF or image", async () => {
    expect(await msg(inc.createMyIncome(await as(ids.a), base(), { name: "x.exe", bytes: Buffer.from("MZ") }))).toMatch(/PDF, PNG, JPG or WebP/);
  });
});
