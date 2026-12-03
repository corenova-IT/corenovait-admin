"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

type Action = (p: { ok?: string; error?: string }, fd: FormData) => Promise<{ ok?: string; error?: string }>;

/** One small form per currency: "1 USD = ___ AUD". */
export function RatesForm({ base, currencies, rates, action }: { base: string; currencies: string[]; rates: Record<string, string>; action: Action }) {
  return (
    <div className="flex flex-col gap-3 px-5 pb-5">
      {currencies.filter((c) => c !== base).map((c) => (
        <Row key={c} base={base} currency={c} rate={rates[c] ?? ""} action={action} />
      ))}
    </div>
  );
}

function Row({ base, currency, rate, action }: { base: string; currency: string; rate: string; action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3 text-sm" noValidate>
      <input type="hidden" name="currency" value={currency} />
      <label htmlFor={`rate-${currency}`} className="w-24 text-ink">1 {currency} =</label>
      <Input id={`rate-${currency}`} name="rate" inputMode="decimal" defaultValue={rate} className="w-36" />
      <span className="text-muted">{base}</span>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      {state.error && <span role="alert" className="text-danger-text">{state.error}</span>}
      {state.ok && <span className="text-muted">{state.ok}</span>}
    </form>
  );
}
