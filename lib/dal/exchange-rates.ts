import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema, type Db, type Tx } from "@/lib/db";
import { parseRate } from "@/lib/money";
import { PRICE_CURRENCIES } from "@/lib/project-info";
import { actorRef, writeAudit } from "./audit";
import { requirePerm, RuleError, type Actor } from "./guard";
import { rateToDecimal } from "./internal";

/**
 * The company exchange rates: what one unit of a currency is worth in the base currency. Only an admin sets them
 * (Settings); everyone's project prices are converted with them, so nobody types a rate on a project.
 */
const { exchangeRates, settings } = schema;

/** { USD: "1.5", ... } including the base currency at 1. Not sensitive: used to convert prices for display. */
export async function companyRates(db: Db | Tx = getDb()): Promise<Record<string, string>> {
  const [[s], rows] = await Promise.all([db.select({ b: settings.baseCurrency }).from(settings).where(eq(settings.id, 1)), db.select().from(exchangeRates)]);
  const out: Record<string, string> = {};
  for (const r of rows) out[r.currency] = String(Number(r.rateToBase));
  out[s?.b ?? "AUD"] = "1";
  return out;
}

export async function setCompanyRate(actor: Actor, currency: string, rawRate: string): Promise<void> {
  requirePerm(actor, "settings", "edit");
  if (!actor.isAdmin) throw new RuleError("Only admins can change exchange rates.");
  const code = currency.trim().toUpperCase();
  if (!(PRICE_CURRENCIES as readonly string[]).includes(code)) throw new RuleError("Choose one of the listed currencies.");
  let rate: string;
  try {
    rate = rateToDecimal(parseRate(rawRate.trim()));
  } catch (e) {
    throw new RuleError(e instanceof Error ? e.message : "Check the rate.");
  }
  if (!(Number(rate) > 0)) throw new RuleError("Enter a rate above zero.");
  await getDb().transaction(async (tx) => {
    const [before] = await tx.select().from(exchangeRates).where(eq(exchangeRates.currency, code)).for("update");
    await tx.insert(exchangeRates).values({ currency: code, rateToBase: rate, updatedBy: actor.userId }).onDuplicateKeyUpdate({ set: { rateToBase: rate, updatedBy: actor.userId } });
    await writeAudit(tx, actorRef(actor), { action: before ? "update" : "create", entity: "exchange_rates", entityId: code, summary: `Exchange rate for ${code} set to ${Number(rate)}`, before: before ? { rate: before.rateToBase } : undefined, after: { rate } });
  });
}
