"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/Field";
import { CHANNELS, CHANNEL_LABEL, OUTCOMES, OUTCOME_LABEL } from "@/lib/marketing";
import { MoneyFields } from "@/components/partner/MoneyFields";
import { PRICE_CURRENCIES, PRICE_CURRENCY_LABEL, PROJECT_FEES, PROJECT_STATUSES, PROJECT_STATUS_LABEL, type OptionKind, type SavedOption } from "@/lib/project-info";

/** The three forms a partner uses: expenses, subscriptions and tasks. The server checks everything again. */
export type PartnerState = { ok?: string; error?: string };
export type PartnerAction = (prev: PartnerState, fd: FormData) => Promise<PartnerState>;
export type Choices = {
  streams: Array<{ id: number; name: string }>;
  countries: Array<{ code: string; name: string }>;
  categories: string[];
  projects: Array<{ id: string; name: string; streamId: number }>;
  employees: Array<{ id: string; name: string }>;
  baseCurrency: string;
  /** the last exchange rate this person typed for each currency */
  rates?: Record<string, string>;
};

export type OptionLists = Record<OptionKind, SavedOption[]>;

function Msg({ state }: { state: PartnerState }) {
  if (state.error) return <FormMessage tone="error">{state.error}</FormMessage>;
  if (state.ok) return <FormMessage tone="success">{state.ok}</FormMessage>;
  return null;
}

function StreamCountry({ p, c, streamId, countryCode }: { p: string; c: Choices; streamId?: number | null; countryCode?: string | null }) {
  return (
    <>
      <Field label="Stream" htmlFor={`${p}-stream`}>
        <Select id={`${p}-stream`} name="streamId" required defaultValue={streamId ?? c.streams[0]?.id}>
          {c.streams.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Country" htmlFor={`${p}-country`}>
        <Select id={`${p}-country`} name="countryCode" required defaultValue={countryCode ?? c.countries[0]?.code}>
          {c.countries.map((x) => (
            <option key={x.code} value={x.code}>
              {x.name}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}

export type ExpenseRow = { id: string; expenseDate: string; category: string; vendor: string; description: string; amount: string; currency: string; fxRateToBase: string; isRecurring: boolean; streamId: number | null; countryCode: string | null; projectId: string | null; receiptFileId?: string | null };

export function ExpenseForm({ c, row, action, idPrefix }: { c: Choices; row?: ExpenseRow; action: PartnerAction; idPrefix: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const p = idPrefix;
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" noValidate>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Field label="Date" htmlFor={`${p}-date`}>
        <Input id={`${p}-date`} name="expenseDate" type="date" required defaultValue={row?.expenseDate} />
      </Field>
      <Field label="Category" htmlFor={`${p}-cat`}>
        <Select id={`${p}-cat`} name="category" required defaultValue={row?.category ?? c.categories[0]}>
          {c.categories.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
      </Field>
      <Field label="Vendor" htmlFor={`${p}-vendor`}>
        <Input id={`${p}-vendor`} name="vendor" maxLength={200} defaultValue={row?.vendor} />
      </Field>
      <Field label="Description" htmlFor={`${p}-desc`}>
        <Input id={`${p}-desc`} name="description" maxLength={500} defaultValue={row?.description} />
      </Field>
      <MoneyFields p={p} base={c.baseCurrency} rates={c.rates} defaults={{ amount: row?.amount, currency: row?.currency, rate: row?.fxRateToBase }} />
      <div className="flex items-end gap-2 pb-2">
        <input id={`${p}-rec`} type="checkbox" name="isRecurring" defaultChecked={row?.isRecurring} className="size-[18px] accent-[var(--accent)]" />
        <label htmlFor={`${p}-rec`} className="text-sm text-ink">Recurring</label>
      </div>
      <StreamCountry p={p} c={c} streamId={row?.streamId} countryCode={row?.countryCode} />
      <Field label="Project" htmlFor={`${p}-project`} hint="Optional. Tag a cost to a project to see what that project cost. It must be in the same stream." className="sm:col-span-2">
        <Select id={`${p}-project`} name="projectId" defaultValue={row?.projectId ?? ""}>
          <option value="">No project (office, equipment, other costs)</option>
          {c.projects.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Invoice or receipt" htmlFor={`${p}-doc`} hint={row?.receiptFileId ? "A document is already attached. Choosing another one replaces it (the old one stays stored). PDF, PNG, JPG or WebP." : "Optional. PDF, PNG, JPG or WebP, up to 10 MB."} className="sm:col-span-2">
        <Input id={`${p}-doc`} name="attachment" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" />
        {row?.receiptFileId && (
          <a href={`/api/files/${row.receiptFileId}?download=1`} className="mt-1 text-sm text-accent-text hover:underline">Download the attached document</a>
        )}
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Msg state={state} />
        <Button type="submit" disabled={pending} className="self-start">{pending ? "Saving…" : row ? "Save expense" : "Add expense"}</Button>
      </div>
    </form>
  );
}

export type SubscriptionRow = { id: string; vendor: string; category: string; description: string; amount: string; currency: string; fxRateToBase: string; billingCycle: string; nextDueDate: string; reminderDays: number; paidFrom: string; streamId: number | null; countryCode: string | null };

export function SubscriptionForm({ c, row, action, idPrefix }: { c: Choices; row?: SubscriptionRow; action: PartnerAction; idPrefix: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const p = idPrefix;
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" noValidate>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Field label="Paid to" htmlFor={`${p}-vendor`}>
        <Input id={`${p}-vendor`} name="vendor" required maxLength={200} defaultValue={row?.vendor} />
      </Field>
      <Field label="Category" htmlFor={`${p}-cat`}>
        <Select id={`${p}-cat`} name="category" required defaultValue={row?.category ?? c.categories[0]}>
          {c.categories.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
      </Field>
      <Field label="Description" htmlFor={`${p}-desc`}>
        <Input id={`${p}-desc`} name="description" maxLength={500} defaultValue={row?.description} />
      </Field>
      <Field label="Billing" htmlFor={`${p}-cycle`}>
        <Select id={`${p}-cycle`} name="billingCycle" defaultValue={row?.billingCycle ?? "monthly"}>
          {["weekly", "monthly", "quarterly", "yearly", "once"].map((x) => (
            <option key={x} value={x}>{x}</option>
          ))}
        </Select>
      </Field>
      <Field label="Amount" htmlFor={`${p}-amount`}>
        <Input id={`${p}-amount`} name="amount" inputMode="decimal" required defaultValue={row?.amount} />
      </Field>
      <Field label="Currency" htmlFor={`${p}-cur`}>
        <Input id={`${p}-cur`} name="currency" maxLength={3} required defaultValue={row?.currency ?? c.baseCurrency} />
      </Field>
      <Field label={`Rate to ${c.baseCurrency}`} htmlFor={`${p}-fx`}>
        <Input id={`${p}-fx`} name="fxRate" inputMode="decimal" defaultValue={row?.fxRateToBase ?? "1"} />
      </Field>
      <Field label="Next due date" htmlFor={`${p}-due`}>
        <Input id={`${p}-due`} name="nextDueDate" type="date" required defaultValue={row?.nextDueDate} />
      </Field>
      <Field label="Remind me (days before)" htmlFor={`${p}-rem`}>
        <Input id={`${p}-rem`} name="reminderDays" inputMode="numeric" defaultValue={String(row?.reminderDays ?? 3)} />
      </Field>
      <Field label="Paid from" htmlFor={`${p}-from`}>
        <Input id={`${p}-from`} name="paidFrom" maxLength={120} defaultValue={row?.paidFrom} />
      </Field>
      <StreamCountry p={p} c={c} streamId={row?.streamId} countryCode={row?.countryCode} />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Msg state={state} />
        <Button type="submit" disabled={pending} className="self-start">{pending ? "Saving…" : row ? "Save subscription" : "Add subscription"}</Button>
      </div>
    </form>
  );
}

export type TaskRow = { id: string; title: string; description: string; status: string; priority: string; dueDate: string | null; streamId: number | null; projectId: string | null; assigneeId: string | null };

export function TaskForm({ c, row, action, idPrefix }: { c: Choices; row?: TaskRow; action: PartnerAction; idPrefix: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const p = idPrefix;
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" noValidate>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Field label="Task" htmlFor={`${p}-title`} className="sm:col-span-2">
        <Input id={`${p}-title`} name="title" required maxLength={200} defaultValue={row?.title} />
      </Field>
      <Field label="Details" htmlFor={`${p}-desc`} className="sm:col-span-2">
        <Textarea id={`${p}-desc`} name="description" rows={3} defaultValue={row?.description} />
      </Field>
      <Field label="Status" htmlFor={`${p}-status`}>
        <Select id={`${p}-status`} name="status" defaultValue={row?.status ?? "todo"}>
          <option value="todo">To do</option>
          <option value="in_progress">In progress</option>
          <option value="review">Review</option>
          <option value="done">Done</option>
        </Select>
      </Field>
      <Field label="Priority" htmlFor={`${p}-prio`}>
        <Select id={`${p}-prio`} name="priority" defaultValue={row?.priority ?? "medium"}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </Select>
      </Field>
      <Field label="Deadline" htmlFor={`${p}-due`}>
        <Input id={`${p}-due`} name="dueDate" type="date" defaultValue={row?.dueDate ?? ""} />
      </Field>
      <Field label="Stream" htmlFor={`${p}-stream`}>
        <Select id={`${p}-stream`} name="streamId" required defaultValue={row?.streamId ?? c.streams[0]?.id}>
          {c.streams.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Assigned to" htmlFor={`${p}-assignee`} hint="One of your employees. If the task has a project, they must be on it." className="sm:col-span-2">
        <Select id={`${p}-assignee`} name="assigneeId" defaultValue={row?.assigneeId ?? ""}>
          <option value="">Nobody</option>
          {c.employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Project" htmlFor={`${p}-project`} hint="Optional. It must be in the same stream." className="sm:col-span-2">
        <Select id={`${p}-project`} name="projectId" defaultValue={row?.projectId ?? ""}>
          <option value="">No project</option>
          {c.projects.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Msg state={state} />
        <Button type="submit" disabled={pending} className="self-start">{pending ? "Saving…" : row ? "Save task" : "Add task"}</Button>
      </div>
    </form>
  );
}

/** Records this payment as a cost and moves the due date on. The date defaults to today. */
export function MarkPaidForm({ id, action }: { id: string; action: PartnerAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Paid on" htmlFor={`paid-${id}`} hint="Leave blank for today">
        <Input id={`paid-${id}`} name="paidDate" type="date" />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Recording…" : "Mark as paid"}</Button>
      <div className="basis-full"><Msg state={state} /></div>
    </form>
  );
}

export type NicheChoice = { id: number; name: string; subs: Array<{ id: number; name: string; isCustom: boolean }> };
export type LeadChoice = { id: string; name: string };

/** Niche, then its sub-category, with a box to add your own sub-category if the right one isn't listed. */
export function NichePicker({ niches, nicheId, subNicheId, idPrefix }: { niches: NicheChoice[]; nicheId?: number | null; subNicheId?: number | null; idPrefix: string }) {
  const [niche, setNiche] = useState<string>(nicheId ? String(nicheId) : "");
  const subs = niches.find((n) => String(n.id) === niche)?.subs ?? [];
  return (
    <>
      <Field label="Kind of work" htmlFor={`${idPrefix}-niche`}>
        <Select id={`${idPrefix}-niche`} name="nicheId" value={niche} onChange={(e) => setNiche(e.target.value)}>
          <option value="">Not set</option>
          {niches.map((n) => (
            <option key={n.id} value={n.id}>{n.name}</option>
          ))}
        </Select>
      </Field>
      {niche && (
        <>
          <Field label="Sub-category" htmlFor={`${idPrefix}-sub`}>
            <Select id={`${idPrefix}-sub`} name="subNicheId" key={niche} defaultValue={subs.some((x) => x.id === subNicheId) ? String(subNicheId) : ""}>
              <option value="">Not set</option>
              {subs.map((x) => (
                <option key={x.id} value={x.id}>{x.name}{x.isCustom ? " (added by a partner)" : ""}</option>
              ))}
            </Select>
          </Field>
          <Field label="Or add your own" htmlFor={`${idPrefix}-new-sub`} hint="Type a new sub-category; it is saved for next time.">
            <Input id={`${idPrefix}-new-sub`} name="newSubNiche" maxLength={80} placeholder="e.g. Webflow" />
          </Field>
        </>
      )}
    </>
  );
}

/** A text box that suggests what you saved before, and accepts anything new you type (it is saved for next time). */
export function TypeOrPick({ id, name, label, options, hint, defaultValue, className }: { id: string; name: string; label: string; options: SavedOption[]; hint?: string; defaultValue?: string | null; className?: string }) {
  return (
    <Field label={label} htmlFor={id} hint={hint} className={className}>
      <Input id={id} name={name} list={`${id}-list`} maxLength={200} defaultValue={defaultValue ?? ""} autoComplete="off" />
      <datalist id={`${id}-list`}>
        {options.map((o) => (
          <option key={o.id} value={o.value} />
        ))}
      </datalist>
    </Field>
  );
}

/** Led by: me, someone on my team, or any name you type (saved for next time). */
export function LeadPicker({ id, leads, saved, leadId, leadName }: { id: string; leads: LeadChoice[]; saved: SavedOption[]; leadId?: string | null; leadName?: string | null }) {
  const [pick, setPick] = useState<string>(leadName ? "__other" : leadId && leads.some((l) => l.id === leadId) ? leadId : "");
  return (
    <>
      <Field label="Led by" htmlFor={`${id}-lead`} hint="Me, someone on your team, or type any name.">
        <Select id={`${id}-lead`} name="leadUserId" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Me</option>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
          <option value="__other">Someone else (type a name)</option>
        </Select>
      </Field>
      {pick === "__other" && <TypeOrPick id={`${id}-leadname`} name="leadName" label="Their name" options={saved} defaultValue={leadName} />}
    </>
  );
}

/** Status, client, website, price and the "what we did" notes. Shared by the add form and the edit form. */
export function ProjectInfoFields({ id, c, options, info, withLead }: { id: string; c: { baseCurrency: string; rates?: Record<string, string> }; options: OptionLists; info?: ProjectInfoRow; withLead?: boolean }) {
  return (
    <>
      <TypeOrPick id={`${id}-client`} name="clientName" label="Client name" options={options.client_name} defaultValue={info?.clientName} hint="Pick one you used before, or type a new one." />
      <Field label="Client website" htmlFor={`${id}-site`} hint="For example https://example.com">
        <Input id={`${id}-site`} name="websiteUrl" inputMode="url" maxLength={300} defaultValue={info?.websiteUrl ?? ""} />
      </Field>
      <Field label="Project price" htmlFor={`${id}-price`}>
        <Input id={`${id}-price`} name="price" inputMode="decimal" defaultValue={info?.price ?? ""} />
      </Field>
      <Field label="Currency" htmlFor={`${id}-price-cur`}>
        <Select id={`${id}-price-cur`} name="priceCurrency" defaultValue={info?.priceCurrency ?? "USD"}>
          {[...new Set<string>([...PRICE_CURRENCIES, ...(info?.priceCurrency ? [info.priceCurrency] : [])])].map((k) => (
            <option key={k} value={k}>{PRICE_CURRENCY_LABEL[k] ?? k}</option>
          ))}
        </Select>
      </Field>
      <fieldset className="grid basis-full gap-3 rounded-[14px] border border-line p-3 sm:col-span-2 sm:grid-cols-4">
        <legend className="px-1 text-sm text-ink">Taxes and fees on this price (optional, same currency)</legend>
        {PROJECT_FEES.map((f) => (
          <Field key={f.key} label={f.label} htmlFor={`${id}-${f.key}`}>
            <Input id={`${id}-${f.key}`} name={f.key} inputMode="decimal" defaultValue={info?.[f.key] ?? ""} />
          </Field>
        ))}
      </fieldset>
      <Field label="Date we got it" htmlFor={`${id}-got`}>
        <Input id={`${id}-got`} name="receivedOn" type="date" defaultValue={info?.receivedOn ?? ""} />
      </Field>
      <Field label="Deliver by" htmlFor={`${id}-due`} hint="Shows as a deadline on your calendar while the project is ongoing.">
        <Input id={`${id}-due`} name="dueOn" type="date" defaultValue={info?.dueOn ?? ""} />
      </Field>
      <Field label="Status" htmlFor={`${id}-status`}>
        <Select id={`${id}-status`} name="status" defaultValue={info?.status ?? "ongoing"}>
          {PROJECT_STATUSES.map((k) => (
            <option key={k} value={k}>{PROJECT_STATUS_LABEL[k]}</option>
          ))}
        </Select>
      </Field>
      <TypeOrPick id={`${id}-stream-label`} name="streamLabel" label="Custom stream name" options={options.stream_label} defaultValue={info?.streamLabel} hint="Optional. Use it when the work came from somewhere that is not in your stream list." />
      <TypeOrPick id={`${id}-kind-label`} name="kindLabel" label="Kind of work" options={options.kind_label} defaultValue={info?.kindLabel} hint="Type any kind of work. It is saved for next time." />
      {withLead && <TypeOrPick id={`${id}-lead-name`} name="leadName" label="Led by" options={options.lead_name} defaultValue={info?.leadName} hint="Type any name, or pick one you used before." />}
      <Field label="What we did for this client" htmlFor={`${id}-notes`} hint="Write what you built and how, so you can find it again when they come back." className="basis-full">
        <Textarea id={`${id}-notes`} name="workNotes" rows={4} maxLength={10000} defaultValue={info?.workNotes ?? ""} />
      </Field>
    </>
  );
}

export type ProjectInfoRow = { leadName?: string | null; clientName: string | null; websiteUrl: string | null; workNotes: string | null; status: string; price: string; priceCurrency: string | null; receivedOn?: string | null; dueOn?: string | null; feePlatform?: string; feeWithdrawal?: string; feeVat?: string; feeOther?: string; streamLabel: string | null; kindLabel: string | null };

/** Add a project with all its details, or rename one. */
export function ProjectForm({ c, row, action, idPrefix, niches, leads, options }: { c: Choices; row?: { id: string; name: string }; action: PartnerAction; idPrefix: string; niches?: NicheChoice[]; leads?: LeadChoice[]; options?: OptionLists }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
      {row && <input type="hidden" name="id" value={row.id} />}
      {!row && (
        <Field label="Stream" htmlFor={`${idPrefix}-stream`}>
          <Select id={`${idPrefix}-stream`} name="streamId" required defaultValue={c.streams[0]?.id}>
            {c.streams.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Project name" htmlFor={`${idPrefix}-name`} className="min-w-56 flex-1">
        <Input id={`${idPrefix}-name`} name="name" required maxLength={120} defaultValue={row?.name} />
      </Field>
      {!row && niches && <NichePicker niches={niches} idPrefix={idPrefix} />}
      {!row && leads && options && <LeadPicker id={idPrefix} leads={leads} saved={options.lead_name} />}
      {!row && options && (
        <div className="grid basis-full gap-4 sm:grid-cols-2">
          <ProjectInfoFields id={idPrefix} c={c} options={options} />
        </div>
      )}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : row ? "Rename" : "Add project"}</Button>
      <div className="basis-full"><Msg state={state} /></div>
    </form>
  );
}

/** Change an existing project's client, website, status, price and notes. */
export function ProjectInfoForm({ project, c, options, action }: { project: { id: string } & ProjectInfoRow; c: Choices; options: OptionLists; action: PartnerAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" noValidate>
      <input type="hidden" name="id" value={project.id} />
      <ProjectInfoFields id={`info-${project.id}`} c={c} options={options} info={project} />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Msg state={state} />
        <Button type="submit" variant="secondary" disabled={pending} className="self-start">{pending ? "Saving…" : "Save project details"}</Button>
      </div>
    </form>
  );
}

/** Your saved "add your own" entries, with a button to remove each one from your lists (projects that used it keep it). */
export function SavedOptionsManager({ options, action }: { options: OptionLists; action: PartnerAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  const labels: Record<OptionKind, string> = { client_name: "Clients", stream_label: "Custom streams", kind_label: "Custom kinds of work", lead_name: "People who lead" };
  const kinds = (Object.keys(labels) as OptionKind[]).filter((k) => options[k].length > 0);
  if (kinds.length === 0) return <p className="text-sm text-muted">Nothing saved yet. Anything new you type when adding a project is saved here for next time.</p>;
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {kinds.map((k) => (
        <div key={k}>
          <div className="mb-2 text-sm font-semibold text-ink">{labels[k]}</div>
          <ul className="flex flex-wrap gap-2">
            {options[k].map((o) => (
              <li key={o.id} className="flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm text-ink">
                {o.value}
                <button type="submit" name="optionId" value={o.id} disabled={pending} aria-label={`Remove ${o.value}`} className="text-muted hover:text-ink">×</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <Msg state={state} />
    </form>
  );
}

/** Change an existing project's kind of work and lead. */
export function ProjectKindForm({ project, niches, leads, action, saved }: { project: { id: string; nicheId: number | null; subNicheId: number | null; leadId: string | null; leadName?: string | null }; niches: NicheChoice[]; leads: LeadChoice[]; action: PartnerAction; saved?: SavedOption[] }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3" noValidate>
      <input type="hidden" name="id" value={project.id} />
      <NichePicker niches={niches} nicheId={project.nicheId} subNicheId={project.subNicheId} idPrefix={`kind-${project.id}`} />
      <LeadPicker id={`lead-${project.id}`} leads={leads} saved={saved ?? []} leadId={project.leadId} leadName={project.leadName} />
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save kind of work and lead"}</Button>
      <div className="basis-full"><Msg state={state} /></div>
    </form>
  );
}

/** Team visible, and which of the partner's employees are on the project. */
export function ProjectTeamForm({ project, employees, action }: { project: { id: string; teamVisible: boolean; members: string[] }; employees: Array<{ id: string; name: string }>; action: PartnerAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={project.id} />
      <fieldset>
        <legend className="label-mono mb-2">Who is on this project</legend>
        {employees.length === 0 ? (
          <p className="text-sm text-muted">You have no employees yet. Invite some on the My team page.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {employees.map((e) => (
              <li key={e.id} className="flex items-center gap-2">
                <input id={`pm-${project.id}-${e.id}`} type="checkbox" name="employeeIds" value={e.id} defaultChecked={project.members.includes(e.id)} className="size-[18px] accent-[var(--accent)]" />
                <label htmlFor={`pm-${project.id}-${e.id}`} className="text-sm text-ink">{e.name}</label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <div className="flex items-start gap-2">
        <input id={`tv-${project.id}`} type="checkbox" name="teamVisible" defaultChecked={project.teamVisible} className="mt-0.5 size-[18px] accent-[var(--accent)]" />
        <label htmlFor={`tv-${project.id}`} className="text-sm text-ink">
          Team visible
          <span className="block text-xs text-muted">Off by default. When on, people on this project see each other&apos;s name and whether they are online. Never tasks, chats, hours or costs.</span>
        </label>
      </div>
      <Msg state={state} />
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">{pending ? "Saving…" : "Save team"}</Button>
    </form>
  );
}

/** Archive or restore a project. */
export function ProjectActiveButton({ id, active, action }: { id: string; active: boolean; action: PartnerAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">{pending ? "Saving…" : active ? "Archive this project" : "Restore this project"}</Button>
      <Msg state={state} />
    </form>
  );
}

/** Invite an employee. They always get the Employee role, for this partner only. */
export function InviteEmployeeForm({ action }: { action: PartnerAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Email" htmlFor="emp-email">
        <Input id="emp-email" name="email" type="email" required autoComplete="off" />
      </Field>
      <Field label="Full name" htmlFor="emp-name">
        <Input id="emp-name" name="fullName" required maxLength={120} />
      </Field>
      <Field label="Job title" htmlFor="emp-title" hint="Optional">
        <Input id="emp-title" name="jobTitle" maxLength={120} />
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Msg state={state} />
        <Button type="submit" disabled={pending} className="self-start">{pending ? "Sending invite…" : "Send invite"}</Button>
        <p className="text-xs text-muted">They get an email to choose a password. They can only see their own tasks, projects and hours, never any money.</p>
      </div>
    </form>
  );
}

/** Archive keeps the record but hides it from every list. */
export function ArchiveButton({ id, action, label }: { id: string; action: PartnerAction; label: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">{pending ? "Archiving…" : label}</Button>
      <Msg state={state} />
    </form>
  );
}

export type IncomeRow = { id: string; entryDate: string; client: string; description: string; amount: string; currency: string; fxRateToBase: string; invoiceRef: string; status: string; streamId: number | null; countryCode: string | null; projectId: string | null; notes: string; invoiceFileId?: string | null };

/** A partner's income entry: add or edit. Never a representative, commission or share (the server refuses those anyway). */
export function IncomeForm({ c, row, action, idPrefix }: { c: Choices; row?: IncomeRow; action: PartnerAction; idPrefix: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const p = idPrefix;
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" noValidate>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Field label="Date" htmlFor={`${p}-date`}>
        <Input id={`${p}-date`} name="entryDate" type="date" required defaultValue={row?.entryDate} />
      </Field>
      <Field label="Client" htmlFor={`${p}-client`}>
        <Input id={`${p}-client`} name="client" maxLength={200} defaultValue={row?.client} />
      </Field>
      <Field label="Description" htmlFor={`${p}-desc`}>
        <Input id={`${p}-desc`} name="description" maxLength={500} defaultValue={row?.description} />
      </Field>
      <Field label="Invoice number" htmlFor={`${p}-ref`}>
        <Input id={`${p}-ref`} name="invoiceRef" maxLength={80} defaultValue={row?.invoiceRef} />
      </Field>
      <MoneyFields p={p} base={c.baseCurrency} rates={c.rates} defaults={{ amount: row?.amount, currency: row?.currency, rate: row?.fxRateToBase }} />
      <Field label="Status" htmlFor={`${p}-status`}>
        <Select id={`${p}-status`} name="status" defaultValue={row?.status ?? "paid"}>
          <option value="paid">Paid</option>
          <option value="pending">Not paid yet</option>
          <option value="overdue">Overdue</option>
        </Select>
      </Field>
      <StreamCountry p={p} c={c} streamId={row?.streamId} countryCode={row?.countryCode} />
      <Field label="Project" htmlFor={`${p}-project`} hint="Optional. Projects with revenue shares set by an admin cannot be used here." className="sm:col-span-2">
        <Select id={`${p}-project`} name="projectId" defaultValue={row?.projectId ?? ""}>
          <option value="">No project</option>
          {c.projects.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Notes" htmlFor={`${p}-notes`} className="sm:col-span-2">
        <Textarea id={`${p}-notes`} name="notes" rows={2} maxLength={5000} defaultValue={row?.notes} />
      </Field>
      <Field label="Invoice" htmlFor={`${p}-doc`} hint={row?.invoiceFileId ? "An invoice is already attached. Choosing another replaces it. PDF, PNG, JPG or WebP." : "Optional. PDF, PNG, JPG or WebP, up to 10 MB."} className="sm:col-span-2">
        <Input id={`${p}-doc`} name="attachment" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" />
        {row?.invoiceFileId && <a href={`/api/files/${row.invoiceFileId}?download=1`} className="mt-1 text-sm text-accent-text hover:underline">Download the attached invoice</a>}
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Msg state={state} />
        <Button type="submit" disabled={pending} className="self-start">{pending ? "Saving…" : row ? "Save income" : "Add income"}</Button>
      </div>
    </form>
  );
}

export type ActivityRow = { id: string; occurredAt: string; channel: string; contactName: string; contactCompany: string; outcome: string; dealValue: string; dealCurrency: string; dealFxRate: string; streamId: number | null; notes: string };

/** A partner's outreach: a call, email or referral in one of their streams. Always logged as themselves, never in a campaign. */
export function ActivityForm({ c, row, action, idPrefix }: { c: Choices; row?: ActivityRow; action: PartnerAction; idPrefix: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [outcome, setOutcome] = useState(row?.outcome ?? "no_response");
  const p = idPrefix;
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2" noValidate>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Field label="When" htmlFor={`${p}-when`}>
        <Input id={`${p}-when`} name="occurredAt" type="datetime-local" required defaultValue={row?.occurredAt} />
      </Field>
      <Field label="Stream" htmlFor={`${p}-stream`}>
        <Select id={`${p}-stream`} name="streamId" required defaultValue={row?.streamId ?? c.streams[0]?.id}>
          {c.streams.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Channel" htmlFor={`${p}-channel`}>
        <Select id={`${p}-channel`} name="channel" defaultValue={row?.channel ?? "email"}>
          {CHANNELS.map((k) => (
            <option key={k} value={k}>{CHANNEL_LABEL[k]}</option>
          ))}
        </Select>
      </Field>
      <Field label="What happened" htmlFor={`${p}-outcome`}>
        <Select id={`${p}-outcome`} name="outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          {OUTCOMES.map((k) => (
            <option key={k} value={k}>{OUTCOME_LABEL[k]}</option>
          ))}
        </Select>
      </Field>
      <Field label="Who you contacted" htmlFor={`${p}-name`}>
        <Input id={`${p}-name`} name="contactName" required maxLength={200} defaultValue={row?.contactName} />
      </Field>
      <Field label="Their company" htmlFor={`${p}-company`}>
        <Input id={`${p}-company`} name="contactCompany" maxLength={200} defaultValue={row?.contactCompany} />
      </Field>
      {outcome === "deal_won" && (
        <>
          <Field label="Deal value" htmlFor={`${p}-deal`} hint="Optional">
            <Input id={`${p}-deal`} name="dealValue" inputMode="decimal" defaultValue={row?.dealValue} />
          </Field>
          <Field label="Currency" htmlFor={`${p}-dcur`}>
            <Input id={`${p}-dcur`} name="dealCurrency" maxLength={3} defaultValue={row?.dealCurrency || c.baseCurrency} />
          </Field>
          <Field label={`Rate to ${c.baseCurrency}`} htmlFor={`${p}-dfx`} hint="1 when the currency is the same">
            <Input id={`${p}-dfx`} name="dealFxRate" inputMode="decimal" defaultValue={row?.dealFxRate || "1"} />
          </Field>
        </>
      )}
      <Field label="Notes" htmlFor={`${p}-notes`} className="sm:col-span-2">
        <Textarea id={`${p}-notes`} name="notes" rows={2} maxLength={5000} defaultValue={row?.notes} />
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Msg state={state} />
        <Button type="submit" disabled={pending} className="self-start">{pending ? "Saving…" : row ? "Save outreach" : "Log outreach"}</Button>
      </div>
    </form>
  );
}
