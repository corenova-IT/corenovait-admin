import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/States";
import { requirePerm } from "@/lib/auth/session";
import { myStreams } from "@/lib/dal/partner-streams";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "My streams" };

/** Each stream a partner runs: its countries, this month's and total figures, and its projects, all in one place. */
export default async function MyStreamsPage() {
  const actor = await requirePerm("stream_partner");
  const d = await myStreams(actor);
  const back = <Link href="/my-dashboard" className="text-sm text-accent-text hover:underline">Back to my dashboard</Link>;
  if (!d.hasData) {
    return (
      <>
        <PageHeader title="My streams" subtitle="The streams and countries you run" actions={back} />
        <Card>
          <EmptyState title="Nothing to show yet">You need at least one stream and one country. Ask an admin.</EmptyState>
        </Card>
      </>
    );
  }
  const money = (n: number) => formatMoney(n, d.baseCurrency);
  return (
    <>
      <PageHeader title="My streams" subtitle={`Each place you earn from, with its money and projects. Your countries: ${d.countries.map((c) => c.name).join(", ")}`} actions={back} />
      <div className="flex flex-col gap-[var(--space-gap)]">
        {d.streams.map((s) => (
          <Card key={s.id}>
            <CardHeader title={s.name} subtitle={s.figures ? `Profit this month ${money(s.figures.netMonthBaseMinor)}` : undefined} />
            <div className="grid gap-4 p-5 pt-0 sm:grid-cols-3">
              <div><div className="text-sm text-muted">Revenue this month</div><div className="text-ink">{money(s.figures?.revenueMonthBaseMinor ?? 0)}</div></div>
              <div><div className="text-sm text-muted">Costs this month</div><div className="text-ink">{money(s.figures?.costsMonthBaseMinor ?? 0)}</div></div>
              <div><div className="text-sm text-muted">Profit, all time</div><div className="text-ink">{money(s.figures?.netTotalBaseMinor ?? 0)}</div></div>
            </div>
            <div className="border-t border-line/70 px-5 py-4">
              <div className="mb-2 text-sm font-semibold text-ink">Projects</div>
              {s.projects.length === 0 ? (
                <p className="text-sm text-muted">No projects in this stream yet.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {s.projects.map((p) => (
                    <li key={p.id}><Badge tone={p.active ? "green" : "amber"}>{p.name}{p.active ? "" : " (archived)"}</Badge></li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
