import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { RESPONDED, ratePct } from "@/lib/marketing";
import { toLocalInput } from "@/lib/zoned";
import { actorRef, writeAudit } from "./audit";
import { activityValues, companyTimezone, type ActivityInput } from "./marketing";
import { RuleError, requirePerm, type Actor } from "./guard";
import { NotFound, assertStreamAllowed, partnerScope, streamRowsWhere } from "./scope";

/**
 * A Partner's outreach: the calls, emails and referrals they log for their own streams. Every row carries a stream,
 * and a Partner only ever sees and changes rows in their own streams (lib/dal/scope.ts), logged by them. They are
 * always the owner of what they log, and it never goes into a campaign (campaign names are shared by the whole company,
 * so a Partner can't see or create them). There is no delete: a wrong entry is corrected by editing it.
 */
const { marketingActivities: acts, streams } = schema;

function ensure(actor: Actor, action: "view" | "create" | "edit") {
  requirePerm(actor, "stream_partner", action);
  partnerScope(actor);
}
const own = (actor: Actor) => and(streamRowsWhere(actor, { streamId: acts.streamId }), eq(acts.createdBy, actor.userId));

export type MyActivity = typeof acts.$inferSelect & { streamName: string; occurredLocal: string };

export async function myMarketing(actor: Actor, limit = 100) {
  ensure(actor, "view");
  const db = getDb();
  const tz = await companyTimezone(db);
  const [rows, [tally]] = await Promise.all([
    db
      .select({ a: acts, streamName: streams.name })
      .from(acts)
      .innerJoin(streams, eq(streams.id, acts.streamId))
      .where(own(actor))
      .orderBy(desc(acts.occurredAt), asc(acts.id))
      .limit(limit),
    db
      .select({
        touches: sql<string>`count(*)`,
        responded: sql<string>`coalesce(sum(${acts.outcome} in (${sql.join(RESPONDED.map((o) => sql`${o}`), sql`, `)})), 0)`,
        won: sql<string>`coalesce(sum(${acts.outcome} = 'deal_won'), 0)`,
        wonValue: sql<string>`coalesce(sum(case when ${acts.outcome} = 'deal_won' then ${acts.dealValueBaseMinor} end), 0)`,
      })
      .from(acts)
      .where(own(actor)),
  ]);
  const touches = Number(tally?.touches ?? 0);
  const responded = Number(tally?.responded ?? 0);
  return {
    rows: rows.map((r): MyActivity => ({ ...r.a, streamName: r.streamName, occurredLocal: toLocalInput(r.a.occurredAt, tz) })),
    summary: { touches, responded, ratePct: ratePct(responded, touches), won: Number(tally?.won ?? 0), wonValueBaseMinor: Number(tally?.wonValue ?? 0) },
  };
}

type PartnerActivityInput = Omit<ActivityInput, "ownerId" | "campaignId"> & { streamId: number | string };

export async function createMyActivity(actor: Actor, input: PartnerActivityInput): Promise<string> {
  ensure(actor, "create");
  const streamId = Number(input.streamId);
  if (!Number.isInteger(streamId) || streamId <= 0) throw new RuleError("Choose a stream.");
  assertStreamAllowed(actor, streamId);
  const db = getDb();
  const values = await activityValues(db, actor, { ...input, ownerId: actor.userId, campaignId: null });
  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(acts).values({ id, ...values, streamId, createdBy: actor.userId });
    const [after] = await tx.select().from(acts).where(eq(acts.id, id));
    await writeAudit(tx, actorRef(actor), { action: "create", entity: "marketing_activities", entityId: id, summary: `Logged outreach: ${values.contactName}`, after });
  });
  return id;
}

export async function updateMyActivity(actor: Actor, id: string, input: PartnerActivityInput) {
  ensure(actor, "edit");
  const streamId = Number(input.streamId);
  if (!Number.isInteger(streamId) || streamId <= 0) throw new RuleError("Choose a stream.");
  assertStreamAllowed(actor, streamId);
  const db = getDb();
  const values = await activityValues(db, actor, { ...input, ownerId: actor.userId, campaignId: null });
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(acts).where(and(eq(acts.id, id), own(actor))).for("update");
    if (!before) throw new NotFound();
    await tx.update(acts).set({ ...values, streamId }).where(eq(acts.id, id));
    const [after] = await tx.select().from(acts).where(eq(acts.id, id));
    await writeAudit(tx, actorRef(actor), { action: "update", entity: "marketing_activities", entityId: id, summary: `Edited outreach: ${after.contactName}`, before, after });
  });
}
