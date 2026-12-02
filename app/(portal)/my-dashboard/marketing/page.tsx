import Link from "next/link";
import { ActivityForm } from "@/components/partner/PartnerForms";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/States";
import { requirePerm } from "@/lib/auth/session";
import { myMarketing } from "@/lib/dal/partner-marketing";
import { myFormChoices } from "@/lib/dal/partner-writes";
import { CHANNEL_LABEL, OUTCOME_LABEL, OUTCOME_TONE, type Channel, type Outcome } from "@/lib/marketing";
import { formatMoney, minorToInput, rateToInput } from "@/lib/money";
import { saveActivity } from "../actions";

export const metadata = { title: "My outreach" };

/** A partner's own outreach (calls, emails, referrals) in their streams. Nothing is deleted: a wrong entry is corrected by editing it. */
export default async function MyOutreachPage() {
  const actor = await requirePerm("stream_partner");
  const [d, c] = await Promise.all([myMarketing(actor), myFormChoices(actor)]);
  const back = <Link href="/my-dashboard" className="text-sm text-accent-text hover:underline">Back to my dashboard</Link>;
  if (!c.hasData) {
    return (
      <>
        <PageHeader title="My outreach" subtitle="Keep a note each time you contact someone to find work: a call, an email or a referral. See how many replied." actions={back} />
        <Card>
          <EmptyState title="Nothing to show yet">You need at least one stream and one country before you can log outreach. Ask an admin.</EmptyState>
        </Card>
      </>
    );
  }
  const s = d.summary;
  return (
    <>
      <PageHeader title="My outreach" subtitle="Keep a note each time you contact someone to find work: a call, an email or a referral. See how many replied." actions={back} />
      <div className="flex flex-col gap-[var(--space-gap)]">
        <Card>
          <CardHeader title="Your numbers" />
          <div className="grid gap-4 p-5 pt-0 sm:grid-cols-4">
            <div><div className="text-sm text-muted">Contacts made</div><div className="text-ink">{s.touches}</div></div>
            <div><div className="text-sm text-muted">Replied</div><div className="text-ink">{s.responded}</div></div>
            <div><div className="text-sm text-muted">Response rate</div><div className="text-ink">{s.ratePct == null ? "None yet" : `${s.ratePct}%`}</div></div>
            <div><div className="text-sm text-muted">Deals won</div><div className="text-ink">{s.won}{s.wonValueBaseMinor > 0 ? ` (${formatMoney(s.wonValueBaseMinor, c.baseCurrency)})` : ""}</div></div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Log outreach" />
          <div className="p-5 pt-0">
            <ActivityForm c={c} action={saveActivity} idPrefix="new-act" />
          </div>
        </Card>
        <Card>
          <CardHeader title="Your outreach" subtitle={`${d.rows.length} shown, newest first`} />
          {d.rows.length === 0 ? (
            <EmptyState title="No outreach yet">Log your first contact above.</EmptyState>
          ) : (
            <ul className="flex flex-col">
              {d.rows.map((r) => (
                <li key={r.id} className="border-b border-line/70 px-5 py-4 last:border-b-0">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold text-ink">{r.contactName}</span>
                        <span className="ml-2 text-sm text-muted">{[r.contactCompany, CHANNEL_LABEL[r.channel as Channel], r.streamName, r.occurredLocal.replace("T", " ")].filter(Boolean).join(" · ")}</span>
                      </span>
                      <Badge tone={OUTCOME_TONE[r.outcome as Outcome]}>{OUTCOME_LABEL[r.outcome as Outcome]}</Badge>
                    </summary>
                    <div className="mt-4">
                      <ActivityForm
                        c={c}
                        action={saveActivity}
                        idPrefix={`act-${r.id}`}
                        row={{ id: r.id, occurredAt: r.occurredLocal, channel: r.channel, contactName: r.contactName, contactCompany: r.contactCompany, outcome: r.outcome, dealValue: r.dealValueMinor != null ? minorToInput(r.dealValueMinor) : "", dealCurrency: r.dealCurrency ?? "", dealFxRate: r.dealFxRateToBase ? rateToInput(r.dealFxRateToBase) : "", streamId: r.streamId, notes: r.notes ?? "" }}
                      />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
