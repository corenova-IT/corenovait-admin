import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema, type Db, type Tx } from "@/lib/db";
import { actorRef, writeAudit } from "./audit";
import { incomeValues, type Attachment, type IncomeInput } from "./finance";
import { saveUpload } from "./files";
import { RuleError, requirePerm, type Actor } from "./guard";
import { NotFound, assertCountryAllowed, assertStreamAllowed, moneyRowsWhere, notHiddenFrom, partnerScope, streamRowsWhere } from "./scope";

/**
 * Income a Partner records for their own streams and countries. Added by the same rules as everything they touch
 * (lib/dal/scope.ts): the stream and country must be theirs, a project must be one of theirs and not hidden from them.
 *
 * It must never change what other people are owed, so:
 *   - a Partner's entry never names a representative or a commission;
 *   - it can't go on a project that has revenue-share partners (an admin enters those payments);
 *   - they can change only entries they entered themselves, and only while the entry has no shares on it.
 * There is no delete and no archive for income: a wrong entry is corrected by editing it, and an admin can remove
 * one. Every add and change writes the audit log with the row before and after.
 */
const { incomeEntries, incomeShares, projectPartners, projects, streams } = schema;

function ensure(actor: Actor, action: "view" | "create" | "edit") {
  requirePerm(actor, "stream_partner", action);
  partnerScope(actor);
}

const own = (db: Db | Tx, actor: Actor) => and(moneyRowsWhere(actor, { streamId: incomeEntries.streamId, countryCode: incomeEntries.countryCode }), notHiddenFrom(db, actor, incomeEntries.projectId));

export type MyIncomeRow = typeof incomeEntries.$inferSelect & { streamName: string; projectName: string | null; /** true when this partner entered it and nothing else depends on it */ editable: boolean };

export async function myIncome(actor: Actor, limit = 100): Promise<MyIncomeRow[]> {
  ensure(actor, "view");
  const db = getDb();
  const rows = await db
    .select({ i: incomeEntries, streamName: streams.name, projectName: projects.name, shares: sql<string>`(select count(*) from ${incomeShares} where ${incomeShares.incomeEntryId} = ${incomeEntries.id})` })
    .from(incomeEntries)
    .innerJoin(streams, eq(streams.id, incomeEntries.streamId))
    .leftJoin(projects, eq(projects.id, incomeEntries.projectId))
    .where(own(db, actor))
    .orderBy(desc(incomeEntries.entryDate), asc(incomeEntries.id))
    .limit(limit);
  return rows.map((r) => ({ ...r.i, streamName: r.streamName, projectName: r.projectName, editable: r.i.createdBy === actor.userId && Number(r.shares) === 0 }));
}

/** A project for their income: theirs, in the entry's stream, not hidden from them, switched on, and with no revenue-share partners. */
async function checkProject(db: Db | Tx, actor: Actor, projectId: string | null | undefined, streamId: number, keepProjectId: string | null = null) {
  if (!projectId) return;
  const [p] = await db
    .select({ id: projects.id, active: projects.active })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.streamId, streamId), streamRowsWhere(actor, { streamId: projects.streamId }), notHiddenFrom(db, actor, projects.id)));
  if (!p) throw new NotFound();
  if (!p.active && p.id !== keepProjectId) throw new RuleError("That project is switched off. Choose another, or switch it back on first.");
  const [shared] = await db.select({ n: sql<string>`count(*)` }).from(projectPartners).where(eq(projectPartners.projectId, projectId));
  if (Number(shared?.n ?? 0) > 0) throw new RuleError("This project has revenue shares set by an admin, so an admin has to enter its payments.");
}

function values(actor: Actor, input: IncomeInput) {
  // never a representative or a commission, whatever the form sent
  const v = incomeValues({ ...input, representativeId: null });
  assertStreamAllowed(actor, v.streamId);
  assertCountryAllowed(actor, v.countryCode);
  return v;
}

export async function createMyIncome(actor: Actor, input: IncomeInput, attachment?: Attachment): Promise<string> {
  ensure(actor, "create");
  const v = values(actor, input);
  const db = getDb();
  await checkProject(db, actor, v.projectId, v.streamId);
  const id = crypto.randomUUID();
  const file = attachment ? await saveUpload(actor, { module: "stream_partner", entityType: "income_entries", entityId: id, ...attachment }) : null;
  await db.transaction(async (tx) => {
    await tx.insert(incomeEntries).values({ id, ...v, representativeId: null, commissionRate: null, invoiceFileId: file?.id ?? null, partnerId: actor.userId, createdBy: actor.userId });
    const [after] = await tx.select().from(incomeEntries).where(eq(incomeEntries.id, id));
    await writeAudit(tx, actorRef(actor), { action: "create", entity: "income_entries", entityId: id, summary: `Added income: ${v.client || v.description || "payment"}`, after });
  });
  return id;
}

export async function updateMyIncome(actor: Actor, id: string, input: IncomeInput, attachment?: Attachment) {
  ensure(actor, "edit");
  const v = values(actor, input);
  const db = getDb();
  const [seen] = await db.select({ createdBy: incomeEntries.createdBy, projectId: incomeEntries.projectId }).from(incomeEntries).where(and(eq(incomeEntries.id, id), own(db, actor)));
  if (!seen) throw new NotFound();
  if (seen.createdBy !== actor.userId) throw new RuleError("An admin entered this payment, so only an admin can change it.");
  await checkProject(db, actor, v.projectId, v.streamId, seen.projectId);
  const file = attachment ? await saveUpload(actor, { module: "stream_partner", entityType: "income_entries", entityId: id, ...attachment }) : null;
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(incomeEntries).where(and(eq(incomeEntries.id, id), own(tx, actor))).for("update");
    if (!before) throw new NotFound();
    if (before.createdBy !== actor.userId) throw new RuleError("An admin entered this payment, so only an admin can change it.");
    const [shared] = await tx.select({ n: sql<string>`count(*)` }).from(incomeShares).where(eq(incomeShares.incomeEntryId, id));
    if (Number(shared?.n ?? 0) > 0) throw new RuleError("An admin has set revenue shares on this payment, so only an admin can change it.");
    await tx.update(incomeEntries).set({ ...v, representativeId: null, commissionRate: null, ...(file ? { invoiceFileId: file.id } : {}) }).where(eq(incomeEntries.id, id));
    const [after] = await tx.select().from(incomeEntries).where(eq(incomeEntries.id, id));
    await writeAudit(tx, actorRef(actor), { action: "update", entity: "income_entries", entityId: id, summary: `Edited income: ${after.client || after.description || "payment"}`, before, after });
  });
}
