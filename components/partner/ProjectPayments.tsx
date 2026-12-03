"use client";

import { useActionState } from "react";
import { Msg } from "@/components/transactions/LedgerForms";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import type { PaymentDue, PaymentEntry } from "@/lib/project-payments";
import { fmtDate } from "@/lib/format";
import { formatMoney, minorToInput } from "@/lib/money";

type State = { ok?: string; error?: string };
type Action = (prev: State, fd: FormData) => Promise<State>;

/** A project's money: each payment with a paid/due switch, and a form to add what isn't recorded yet. */
export function ProjectPayments({
  projectId,
  payments,
  today,
  countries,
  add,
  setStatus,
}: {
  projectId: string;
  payments: PaymentDue;
  today: string;
  countries: Array<{ code: string; name: string }>;
  add: Action;
  setStatus: Action;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-line p-4">
      <h3 className="font-semibold text-ink">Payments</h3>
      {payments.entries.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {payments.entries.map((e) => (
            <EntryRow key={e.id} projectId={projectId} entry={e} action={setStatus} />
          ))}
        </ul>
      )}
      {payments.add ? (
        <AddPayment key={payments.add.remainingMinor} projectId={projectId} currency={payments.add.currency} amount={minorToInput(payments.add.remainingMinor)} today={today} countries={countries} action={add} />
      ) : (
        <p className="text-sm text-muted">{payments.reason}</p>
      )}
    </section>
  );
}

function EntryRow({ projectId, entry, action }: { projectId: string; entry: PaymentEntry; action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <li className="py-2">
      <form action={formAction} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="id" value={projectId} />
        <input type="hidden" name="entryId" value={entry.id} />
        <input type="hidden" name="paid" value={entry.paid ? "0" : "1"} />
        <span className="text-ink">{formatMoney(entry.amountMinor, entry.currency)}</span>
        <span className="text-sm text-muted">{fmtDate(entry.date)}</span>
        <Badge tone={entry.paid ? "green" : "amber"}>{entry.paid ? "Paid" : "Due"}</Badge>
        <Button type="submit" variant="secondary" size="sm" disabled={pending} className="ml-auto">
          {pending ? "…" : entry.paid ? "Mark as due" : "Mark as paid"}
        </Button>
      </form>
      {state.error && (
        <p role="alert" className="mt-1 text-sm text-danger-text">
          {state.error}
        </p>
      )}
    </li>
  );
}

function AddPayment({ projectId, currency, amount, today, countries, action }: { projectId: string; currency: string; amount: string; today: string; countries: Array<{ code: string; name: string }>; action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  const id = `pay-${projectId}`;
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <p className="text-sm text-ink-2">Paid money counts in your totals. Due money shows as still to come. The project&apos;s taxes and fees are taken off in proportion.</p>
      <Msg state={state} />
      <input type="hidden" name="id" value={projectId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={`Amount (${currency})`} htmlFor={`${id}-amount`}>
          <Input id={`${id}-amount`} name="amount" inputMode="decimal" required defaultValue={amount} />
        </Field>
        <Field label="Date paid or due" htmlFor={`${id}-date`}>
          <Input id={`${id}-date`} name="date" type="date" required defaultValue={today} />
        </Field>
        <Field label="Client's country" htmlFor={`${id}-country`}>
          <Select id={`${id}-country`} name="countryCode" required defaultValue={countries.length === 1 ? countries[0].code : ""}>
            <option value="" disabled>
              Choose…
            </option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="status" value="paid" disabled={pending}>
          Mark as paid
        </Button>
        <Button type="submit" name="status" value="pending" variant="secondary" disabled={pending}>
          Mark as due
        </Button>
      </div>
    </form>
  );
}
