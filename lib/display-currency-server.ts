import "server-only";
import { cookies } from "next/headers";
import { CURRENCY_BY_COUNTRY, NO_DISPLAY, DISPLAY_COOKIE, parseDisplayCookie, type DisplayCurrency } from "./display-currency";

/**
 * The currency a person chose to see (from their cookie), or, if they never chose and have exactly one country,
 * that country's currency when a rate for it is known from rates they typed before. Otherwise nothing: the base currency.
 * `rates` is "rate to base" per currency, as typed on their forms (1 PKR = 0.0054 AUD), so 1 base = 1 / rate.
 */
export async function chosenDisplay(base: string, countryCodes: string[], rates: Record<string, string> = {}): Promise<DisplayCurrency | null> {
  const saved = parseDisplayCookie((await cookies()).get(DISPLAY_COOKIE)?.value);
  if (saved) return saved.currency === base || saved.currency === NO_DISPLAY ? null : saved;
  if (countryCodes.length !== 1) return null;
  const currency = CURRENCY_BY_COUNTRY[countryCodes[0]];
  const rate = currency ? Number(rates[currency]) : NaN;
  if (!currency || currency === base || !(rate > 0)) return null;
  return { currency, perBase: Math.round((1 / rate) * 1e6) / 1e6 };
}

/** What to suggest in the rate box for a currency: the inverse of the last rate typed for it, if any. */
export function suggestPerBase(rates: Record<string, string>, currency: string): number | null {
  const rate = Number(rates[currency]);
  return rate > 0 ? Math.round((1 / rate) * 1e6) / 1e6 : null;
}
