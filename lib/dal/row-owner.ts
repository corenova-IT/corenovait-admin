import "server-only";
import { and, eq } from "drizzle-orm";
import { schema, type Db, type Tx } from "@/lib/db";

/**
 * Who a row an admin enters belongs to. Several partners can run the same stream and country, and a partner sees only
 * rows with their own name on them, so an admin's row needs an owner or no partner will ever see it.
 *
 * - On a project: the project's partner.
 * - Otherwise: the one partner who runs that stream (and country, for money), if there is exactly one.
 * - Several partners, or none: nobody. The row stays visible to admins only. (An admin who wants a row to show up for
 *   a partner enters it against one of that partner's projects.)
 */
const { projects, streamPartnerStreams, streamPartnerCountries } = schema;

export async function ownerForRow(db: Db | Tx, where: { streamId?: number | null; countryCode?: string | null; projectId?: string | null }): Promise<string | null> {
  if (where.projectId) {
    const [p] = await db.select({ partnerId: projects.partnerId }).from(projects).where(eq(projects.id, where.projectId));
    if (p?.partnerId) return p.partnerId;
  }
  if (!where.streamId) return null;
  const rows = where.countryCode
    ? await db
        .select({ userId: streamPartnerStreams.userId })
        .from(streamPartnerStreams)
        .innerJoin(streamPartnerCountries, and(eq(streamPartnerCountries.userId, streamPartnerStreams.userId), eq(streamPartnerCountries.countryCode, where.countryCode)))
        .where(eq(streamPartnerStreams.streamId, where.streamId))
    : await db.select({ userId: streamPartnerStreams.userId }).from(streamPartnerStreams).where(eq(streamPartnerStreams.streamId, where.streamId));
  return rows.length === 1 ? rows[0].userId : null;
}
