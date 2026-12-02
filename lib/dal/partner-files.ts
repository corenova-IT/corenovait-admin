import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { hasPerm, type Actor } from "./guard";
import { moneyRowsWhere, notHiddenFrom, partnerScope } from "./scope";

const { expenses, incomeEntries } = schema;

/**
 * May this person download a document attached to this expense? The partner whose stream and country it is in (while
 * it isn't archived), and an admin who can see transactions (not for a project the Owner hid from them). Anyone
 * else, or a missing expense, gets "no" and the route answers 404.
 */
export async function partnerExpenseFileVisible(actor: Actor, expenseId: string): Promise<boolean> {
  const db = getDb();
  if (actor.isAdmin) {
    if (!hasPerm(actor, "transactions", "view")) return false;
    const [row] = await db.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.id, expenseId), notHiddenFrom(db, actor, expenses.projectId)));
    return !!row;
  }
  if (actor.presetId !== "stream_partner" || !hasPerm(actor, "stream_partner", "view")) return false;
  partnerScope(actor);
  const [row] = await db.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.id, expenseId), moneyRowsWhere(actor, { streamId: expenses.streamId, countryCode: expenses.countryCode }), isNull(expenses.archivedAt)));
  return !!row;
}

/**
 * The same question for an invoice attached to a Partner's income entry: that partner (stream, country, not under a
 * project the Owner hid from them) and admins who can see transactions (not for a project hidden from them).
 */
export async function partnerIncomeFileVisible(actor: Actor, incomeId: string): Promise<boolean> {
  const db = getDb();
  if (actor.isAdmin) {
    if (!hasPerm(actor, "transactions", "view")) return false;
    const [row] = await db.select({ id: incomeEntries.id }).from(incomeEntries).where(and(eq(incomeEntries.id, incomeId), notHiddenFrom(db, actor, incomeEntries.projectId)));
    return !!row;
  }
  if (actor.presetId !== "stream_partner" || !hasPerm(actor, "stream_partner", "view")) return false;
  partnerScope(actor);
  const [row] = await db
    .select({ id: incomeEntries.id })
    .from(incomeEntries)
    .where(and(eq(incomeEntries.id, incomeId), moneyRowsWhere(actor, { streamId: incomeEntries.streamId, countryCode: incomeEntries.countryCode }), notHiddenFrom(db, actor, incomeEntries.projectId)));
  return !!row;
}
