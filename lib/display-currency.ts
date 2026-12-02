/**
 * Showing figures in a currency the person picks (AUD, USD, GBP, PKR...). Everything is stored in the base currency;
 * this only changes what is shown, using a rate the person typed themselves ("1 AUD = 277 PKR"). No database access here.
 */

import { formatMoney } from "./money";

export const DISPLAY_COOKIE = "display_currency";
/** Stored when a person chose "back to the base currency", so the country default does not come back. */
export const NO_DISPLAY = "XXX";

/** The currency to start with for a country (only when the person has exactly one country). */
export const CURRENCY_BY_COUNTRY: Record<string, string> = { AU: "AUD", GB: "GBP", UK: "GBP", PK: "PKR", US: "USD", NZ: "NZD", CA: "CAD", IN: "INR", AE: "AED", SG: "SGD" };

export const COMMON_CURRENCIES = ["AUD", "USD", "GBP", "PKR", "EUR", "CAD", "NZD", "AED", "INR"];

/** How much to multiply a base amount by to get the shown amount: "1 base = perBase of currency". */
export type DisplayCurrency = { currency: string; perBase: number };

export function parseDisplayCookie(raw: string | undefined | null): DisplayCurrency | null {
  if (!raw) return null;
  const m = /^([A-Z]{3}):(\d{1,9}(?:\.\d{1,8})?)$/.exec(raw);
  if (!m) return null;
  const perBase = Number(m[2]);
  return perBase > 0 && Number.isFinite(perBase) ? { currency: m[1], perBase } : null;
}

export const serializeDisplay = (d: DisplayCurrency) => `${d.currency}:${String(d.perBase)}`;

/** Parses what a person typed as "how many CUR is 1 base" (a positive number, up to 8 decimals). */
export function parsePerBase(raw: string): number | null {
  const s = raw.trim().replace(/,/g, "");
  if (!/^\d{1,9}(\.\d{1,8})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** Converts an amount in base-currency minor units (cents) to minor units of the shown currency. */
export function convertMinor(baseMinor: number, baseCurrency: string, d: DisplayCurrency | null): { minor: number; currency: string } {
  if (!d || d.currency === baseCurrency) return { minor: baseMinor, currency: baseCurrency };
  // Like the rest of the app, every currency is held in 2-decimal minor units.
  return { minor: Math.round(baseMinor * d.perBase), currency: d.currency };
}

/** Formats a base-currency amount in the currency the person chose to see (or the base currency when none). */
export function formatShown(baseMinor: number, baseCurrency: string, d: DisplayCurrency | null, opts: { cents?: boolean } = {}): string {
  const c = convertMinor(baseMinor, baseCurrency, d);
  return formatMoney(c.minor, c.currency, opts);
}
