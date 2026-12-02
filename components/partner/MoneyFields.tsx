"use client";

import { useState } from "react";
import { Field, Input } from "@/components/ui/Field";
import { formatMoney } from "@/lib/money";

/**
 * Amount, currency and exchange rate, side by side. The rate fills in with the last one you used for that currency,
 * the box under it shows what the amount comes to in the base currency, and it warns when a different currency is
 * left at a rate of 1 (that would count 1 of it as 1 of the base currency). Rates are always typed by people.
 */
export function MoneyFields({
  p,
  base,
  rates,
  names = { amount: "amount", currency: "currency", rate: "fxRate" },
  labels = { amount: "Amount", currency: "Currency" },
  defaults,
  required = true,
}: {
  p: string;
  base: string;
  /** the last rate this person typed for each currency, e.g. { PKR: "0.0054" } */
  rates?: Record<string, string>;
  names?: { amount: string; currency: string; rate: string };
  labels?: { amount: string; currency: string };
  defaults?: { amount?: string; currency?: string | null; rate?: string | null };
  required?: boolean;
}) {
  const [amount, setAmount] = useState(defaults?.amount ?? "");
  const [currency, setCurrency] = useState((defaults?.currency || base).toUpperCase());
  const [rate, setRate] = useState(defaults?.rate || (defaults?.currency && defaults.currency !== base ? "" : "1"));
  const [touched, setTouched] = useState(!!defaults?.rate);
  const same = currency === base;
  const n = Number(amount.replace(/,/g, ""));
  const r = Number(rate);
  const valid = Number.isFinite(n) && n > 0 && Number.isFinite(r) && r > 0;
  const converted = valid ? formatMoney(Math.round(n * r * 100), base) : null;
  const risky = !same && currency.length === 3 && (rate.trim() === "" || r === 1) && amount.trim() !== "";

  const pickCurrency = (raw: string) => {
    const next = raw.toUpperCase().slice(0, 3);
    setCurrency(next);
    if (!touched) setRate(next === base ? "1" : rates?.[next] ?? "");
  };

  return (
    <>
      <Field label={labels.amount} htmlFor={`${p}-amount`}>
        <Input id={`${p}-amount`} name={names.amount} inputMode="decimal" required={required} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label={labels.currency} htmlFor={`${p}-cur`} hint={`Any 3-letter code, like ${base}, USD, GBP or PKR`}>
        <Input id={`${p}-cur`} name={names.currency} maxLength={3} required={required} value={currency} onChange={(e) => pickCurrency(e.target.value)} />
      </Field>
      <Field
        label={`Rate to ${base}`}
        htmlFor={`${p}-fx`}
        hint={same ? `1, because it is already in ${base}` : rates?.[currency] ? `Filled in with your last ${currency} rate. Change it if today's rate is different.` : `How many ${base} one ${currency || "unit"} is worth. Type today's rate.`}
        className="sm:col-span-2"
      >
        <Input
          id={`${p}-fx`}
          name={names.rate}
          inputMode="decimal"
          value={rate}
          onChange={(e) => {
            setTouched(true);
            setRate(e.target.value);
          }}
        />
        {converted && !same && <span className="mt-1 text-sm text-ink">{currency} {amount} is about {converted}</span>}
        {risky && (
          <span role="alert" className="mt-1 text-sm text-red-400">
            The rate is {rate.trim() === "" ? "empty" : "1"}, so {currency} would be counted the same as {base}. Type the real rate.
          </span>
        )}
      </Field>
    </>
  );
}
