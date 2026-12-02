"use client";

import { useActionState } from "react";
import { clearDisplayCurrency, setDisplayCurrency, type PartnerState } from "@/app/(portal)/my-dashboard/actions";
import { COMMON_CURRENCIES, type DisplayCurrency } from "@/lib/display-currency";

/**
 * "Show my figures in ...": changes only what is displayed. Everything stays stored in the base currency.
 * The rate is typed by the person ("1 AUD = 277 PKR"); nothing is looked up online.
 */
export function CurrencySwitcher({ base, current, suggestions }: { base: string; current: DisplayCurrency | null; suggestions: Record<string, number> }) {
  const [state, set, pending] = useActionState<PartnerState, FormData>(setDisplayCurrency, {});
  const [, clear, clearing] = useActionState<PartnerState, FormData>(clearDisplayCurrency, {});
  const options = [...new Set([...COMMON_CURRENCIES, ...(current ? [current.currency] : [])])].filter((c) => c !== base);
  const field = "rounded-[10px] border border-line bg-surface px-2 py-1 text-ink";
  return (
    <div className="mb-4 text-sm">
      <form action={set} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-muted">
          Show figures in
          <select name="currency" defaultValue={current?.currency ?? ""} className={field}>
            <option value="" disabled>Choose…</option>
            {options.map((c) => (
              <option key={c} value={c}>{c}{suggestions[c] ? ` (last rate used: ${suggestions[c]})` : ""}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-muted">
          1 {base} equals
          <input name="perBase" inputMode="decimal" placeholder="e.g. 277" defaultValue={current ? String(current.perBase) : ""} className={`${field} w-28`} />
        </label>
        <button type="submit" disabled={pending} className="rounded-[10px] border border-line px-3 py-1.5 text-ink hover:bg-sunken disabled:opacity-60">Show</button>
        {current && (
          <button type="submit" formAction={clear} disabled={clearing} className="rounded-[10px] px-3 py-1.5 text-accent-text hover:underline">Back to {base}</button>
        )}
      </form>
      {state.error && <p role="alert" className="mt-2 text-danger-text">{state.error}</p>}
      <p className="mt-2 text-xs text-muted">
        {current ? `Showing ${current.currency} at 1 ${base} = ${current.perBase} ${current.currency}, the rate you typed. ` : `Showing ${base}. `}
        This only changes what you see; saved amounts stay in {base}. Type the rate yourself and update it whenever it changes.
      </p>
    </div>
  );
}
