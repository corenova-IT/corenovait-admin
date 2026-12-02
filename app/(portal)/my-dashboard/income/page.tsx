import Link from "next/link";
import { IncomeForm } from "@/components/partner/PartnerForms";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/States";
import { requirePerm } from "@/lib/auth/session";
import { myIncome } from "@/lib/dal/partner-income";
import { myFormChoices } from "@/lib/dal/partner-writes";
import { fmtDate } from "@/lib/format";
import { formatMoney, minorToInput, rateToInput } from "@/lib/money";
import { saveIncome } from "../actions";

export const metadata = { title: "My income" };

/** A partner's own income and payments, in their own streams and countries. Nothing is deleted: a wrong entry is corrected by editing it. */
export default async function MyIncomePage() {
  const actor = await requirePerm("stream_partner");
  const [rows, c] = await Promise.all([myIncome(actor), myFormChoices(actor)]);
  return (
    <>
      <PageHeader title="My income" subtitle="Money clients paid you, or still owe you. Add each payment here and attach the invoice if you have one." actions={<Link href="/my-dashboard" className="text-sm text-accent-text hover:underline">Back to my dashboard</Link>} />
      {!c.hasData ? (
        <Card>
          <EmptyState title="Nothing to show yet">You need at least one stream and one country before you can add income. Ask an admin.</EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-[var(--space-gap)]">
          <Card>
            <CardHeader title="Add income" subtitle="Taxes and fees are added on the Revenue overview page" />
            <div className="p-5 pt-0">
              <IncomeForm c={c} action={saveIncome} idPrefix="new-inc" />
            </div>
          </Card>
          <Card>
            <CardHeader title="Your income" subtitle={`${rows.length} shown, newest first`} />
            {rows.length === 0 ? (
              <EmptyState title="No income yet">Add your first payment above.</EmptyState>
            ) : (
              <ul className="flex flex-col">
                {rows.map((r) => (
                  <li key={r.id} className="border-b border-line/70 px-5 py-4 last:border-b-0">
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="font-semibold text-ink">{r.client || r.description || "Payment"}</span>
                          <span className="ml-2 text-sm text-muted">{[fmtDate(r.entryDate), r.streamName, r.projectName].filter(Boolean).join(" · ")}</span>
                        </span>
                        <Badge tone={r.status === "paid" ? "green" : r.status === "overdue" ? "red" : "amber"}>{r.status === "paid" ? "Paid" : r.status === "overdue" ? "Overdue" : "Not paid yet"}</Badge>
                        <span className="text-ink">
                          {formatMoney(r.amountMinor, r.currency)}
                          {r.currency !== c.baseCurrency && <span className="ml-1 text-xs text-muted">({formatMoney(r.amountBaseMinor ?? 0, c.baseCurrency)})</span>}
                        </span>
                      </summary>
                      <div className="mt-4">
                        {r.editable ? (
                          <IncomeForm
                            c={c}
                            action={saveIncome}
                            idPrefix={`inc-${r.id}`}
                            row={{ id: r.id, entryDate: r.entryDate, client: r.client, description: r.description, amount: minorToInput(r.amountMinor), currency: r.currency, fxRateToBase: rateToInput(r.fxRateToBase), invoiceRef: r.invoiceRef ?? "", status: r.status, streamId: r.streamId, countryCode: r.countryCode, projectId: r.projectId, notes: r.notes ?? "", invoiceFileId: r.invoiceFileId }}
                          />
                        ) : (
                          <p className="text-sm text-muted">An admin entered this payment (or it carries revenue shares), so only an admin can change it.</p>
                        )}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
