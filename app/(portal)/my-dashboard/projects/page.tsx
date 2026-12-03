import Link from "next/link";
import { ProjectActiveButton, ProjectForm, ProjectInfoForm, ProjectKindForm, ProjectTeamForm, SavedOptionsManager } from "@/components/partner/PartnerForms";
import { ProjectPayments } from "@/components/partner/ProjectPayments";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/States";
import { requirePerm } from "@/lib/auth/session";
import { myEmployees } from "@/lib/dal/partner-employees";
import { myProjects, type MyProject } from "@/lib/dal/partner-projects";
import { fmtDate } from "@/lib/format";
import { paymentChoices } from "@/lib/dal/project-payment";
import { myAllOptions } from "@/lib/dal/project-info";
import { myFormChoices } from "@/lib/dal/partner-writes";
import { companyToday } from "@/lib/dal/payments";
import { listNiches } from "@/lib/dal/niches";
import { formatMoney, minorToInput } from "@/lib/money";
import { PROJECT_STATUSES, PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from "@/lib/project-info";
import { recordPayment, removeSavedOption, saveProject, setPaymentStatus, saveProjectInfo, saveProjectKind, saveProjectTeam, setProjectActive } from "../actions";

export const metadata = { title: "My projects" };

/**
 * A partner's projects in their own streams. Each project is a job you were paid (or will be paid) for, with the
 * client, website, price and what you did. Add, edit, archive, set Team visible, and put employees on them.
 */
export default async function MyProjectsPage(props: { searchParams?: Promise<{ status?: string }> }) {
  const actor = await requirePerm("stream_partner");
  const filter = ((await props?.searchParams)?.status ?? "ongoing") as string;
  const c = await myFormChoices(actor);
  if (!c.hasData) {
    return (
      <>
        <PageHeader title="My projects" subtitle="Projects in your streams" />
        <Card>
          <EmptyState title="Nothing to show yet">You need at least one stream and one country before you can add projects. Ask an admin.</EmptyState>
        </Card>
      </>
    );
  }
  const [all, people, niches, options] = await Promise.all([myProjects(actor), myEmployees(actor, await companyToday()), listNiches(actor), myAllOptions(actor)]);
  const staff = people.filter((p) => p.status !== "deactivated").map((p) => ({ id: p.id, name: p.name }));
  const leads = staff;
  const counts = { all: all.length, ongoing: 0, completed: 0, handed_over: 0 } as Record<string, number>;
  for (const p of all) counts[p.status] = (counts[p.status] ?? 0) + 1;
  const rows = filter === "all" ? all : all.filter((p) => p.status === filter);
  const payments = await paymentChoices(actor, rows.map((p) => p.id));
  const tab = (key: string, label: string) => (
    <Link key={key} href={`/my-dashboard/projects?status=${key}`} className={`rounded-full border px-3 py-1 text-sm ${filter === key ? "border-accent bg-accent/10 text-ink" : "border-line text-muted hover:text-ink"}`}>
      {label} ({counts[key] ?? 0})
    </Link>
  );
  return (
    <>
      <PageHeader title="My projects" subtitle="The jobs you are working on. Add a project with its client, price and what you did, and edit it any time." actions={<Link href="/my-dashboard" className="text-sm text-accent-text hover:underline">Back to my dashboard</Link>} />
      <div className="flex flex-col gap-[var(--space-gap)]">
        <Card>
          <CardHeader title="Add a project" subtitle="Only the stream and the name are needed. The rest can be added later." />
          <div className="p-5 pt-0">
            <ProjectForm c={c} action={saveProject} idPrefix="new-project" niches={niches} leads={leads} options={options} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Your projects" subtitle={`${rows.length} shown`} />
          <div className="flex flex-wrap gap-2 px-5 pb-3">
            {tab("ongoing", "Ongoing")}
            {tab("completed", "Completed")}
            {tab("handed_over", "Handed over")}
            {tab("all", "All")}
          </div>
          {rows.length === 0 ? (
            <EmptyState title="No projects here">{filter === "ongoing" ? "Add your first one above, or look at the other tabs." : "Nothing with this status."}</EmptyState>
          ) : (
            <ul className="flex flex-col">
              {rows.map((p) => {
                const due = payments.due[p.id];
                return (
                  <li key={p.id} className="border-b border-line/70 px-5 py-4 last:border-b-0">
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="font-semibold text-ink">{p.name}</span>
                          <span className="ml-2 text-sm text-muted">{[p.clientName && `for ${p.clientName}`, p.streamLabel || p.stream, p.kindLabel || (p.niche && (p.subNiche ? `${p.niche} / ${p.subNiche}` : p.niche)), p.leadName && `led by ${p.leadName}`].filter(Boolean).join(" · ")}</span>
                        </span>
                        {!p.active && <Badge tone="amber">Archived</Badge>}
                        <Badge tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                        {p.priceMinor !== null && p.priceCurrency && <span className="text-ink">{formatMoney(p.priceMinor, p.priceCurrency)}</span>}
                      </summary>
                      <div className="mt-4 flex flex-col gap-5">
                        <ProjectMoneyLine p={p} base={c.baseCurrency} />
                        {due && <ProjectPayments projectId={p.id} payments={due} today={payments.today} countries={payments.countries} add={recordPayment} setStatus={setPaymentStatus} />}
                        {p.websiteUrl && (
                          <a href={p.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-accent-text hover:underline">{p.websiteUrl}</a>
                        )}
                        {p.workNotes && <p className="whitespace-pre-wrap text-sm text-ink-2">{p.workNotes}</p>}
                        <ProjectInfoForm
                          c={c}
                          options={options}
                          action={saveProjectInfo}
                          project={{ id: p.id, clientName: p.clientName, websiteUrl: p.websiteUrl, workNotes: p.workNotes, status: p.status, price: p.priceMinor !== null ? minorToInput(p.priceMinor) : "", priceCurrency: p.priceCurrency, receivedOn: p.receivedOn, dueOn: p.dueOn, feePlatform: fee(p.feePlatformMinor), feeWithdrawal: fee(p.feeWithdrawalMinor), feeVat: fee(p.feeVatMinor), feeOther: fee(p.feeOtherMinor), streamLabel: p.streamLabel, kindLabel: p.kindLabel }}
                        />
                        <ProjectForm c={c} action={saveProject} idPrefix={`proj-${p.id}`} row={{ id: p.id, name: p.name }} />
                        <ProjectKindForm project={{ id: p.id, nicheId: p.nicheId, subNicheId: p.subNicheId, leadId: p.leadId, leadName: p.leadName && !p.leadId ? p.leadName : null }} niches={niches} leads={leads} saved={options.lead_name} action={saveProjectKind} />
                        {p.active && <ProjectTeamForm project={{ id: p.id, teamVisible: p.teamVisible, members: p.members.map((m) => m.id) }} employees={staff} action={saveProjectTeam} />}
                        <ProjectActiveButton id={p.id} active={p.active} action={setProjectActive} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="My saved lists" subtitle="Names you typed when adding projects. They show up as suggestions next time, only for you. Remove one to hide it from the suggestions." />
          <div className="p-5 pt-0">
            <SavedOptionsManager options={options} action={removeSavedOption} />
          </div>
        </Card>
      </div>
    </>
  );
}

const fee = (v: number | null) => (v !== null ? minorToInput(v) : "");

/**
 * Price, taxes and fees, what has been received and what is still to come, all in the project's own currency. Payments
 * are stored in the base currency, so they are turned back using the company rate an admin keeps; without one, the
 * received figure is shown in the base currency.
 */
function ProjectMoneyLine({ p, base }: { p: MyProject; base: string }) {
  const dates = [p.receivedOn && `Got it ${fmtDate(p.receivedOn)}`, p.dueOn && `Deliver by ${fmtDate(p.dueOn)}`].filter(Boolean).join(" · ");
  const fees = (p.feePlatformMinor ?? 0) + (p.feeWithdrawalMinor ?? 0) + (p.feeVatMinor ?? 0) + (p.feeOtherMinor ?? 0);
  const rate = p.priceFx ? Number(p.priceFx) : null;
  const cur = p.priceCurrency;
  const received = cur && rate ? formatMoney(Math.round(p.receivedBaseMinor / rate), cur) : formatMoney(p.receivedBaseMinor, base);
  const left = p.priceMinor !== null && cur && rate ? formatMoney(Math.max(p.priceMinor - Math.round(p.receivedBaseMinor / rate), 0), cur) : null;
  const money = p.priceMinor !== null || p.receivedBaseMinor > 0;
  if (!money && !dates) return null;
  const cell = (label: string, value: string) => (
    <div>
      <div className="text-sm text-muted">{label}</div>
      <div className="text-ink">{value}</div>
    </div>
  );
  return (
    <div className="flex flex-col gap-2">
      {dates && <p className="text-sm text-ink-2">{dates}</p>}
      {money && (
        <div className="grid gap-3 sm:grid-cols-4">
          {cell("Price", p.priceMinor !== null && cur ? formatMoney(p.priceMinor, cur) : "Not set")}
          {cell("After taxes and fees", p.priceMinor !== null && cur ? formatMoney(p.priceMinor - fees, cur) : "Not set")}
          {cell("Received so far", received)}
          {cell("Still to receive", left ?? (p.priceMinor === null ? "Set a price to see this" : "Waiting for an admin to set the rate"))}
        </div>
      )}
    </div>
  );
}
