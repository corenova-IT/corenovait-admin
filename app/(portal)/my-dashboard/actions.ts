"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { DISPLAY_COOKIE, parsePerBase, serializeDisplay } from "@/lib/display-currency";
import { z } from "zod";
import { actorWithPerm, errorMessage } from "@/lib/auth/session";
import * as emp from "@/lib/dal/partner-employees";
import * as pay from "@/lib/dal/employee-pay";
import * as shiftDal from "@/lib/dal/shifts";
import * as pp from "@/lib/dal/partner-projects";
import { recordProjectPayment, setProjectPaymentStatus } from "@/lib/dal/project-payment";
import * as ded from "@/lib/dal/income-deductions";
import { deductionItemsFromForm } from "@/lib/deduction-form";
import { payInputFromForm } from "@/lib/pay-form";
import * as w from "@/lib/dal/partner-writes";
import * as inc from "@/lib/dal/partner-income";
import * as mk from "@/lib/dal/partner-marketing";
import * as pinfo from "@/lib/dal/project-info";
import { inviteEmail, sendMail } from "@/lib/email";
import { RuleError } from "@/lib/dal/guard";
import { limiters, slowDown } from "@/lib/rate-limit";

/**
 * A partner's own expenses, subscriptions and tasks. Permission first, then the form, then the
 * data-access layer (which checks the stream, country and project against their assignment again).
 */
export type PartnerState = { ok?: string; error?: string };

const uuid = z.string().uuid();
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const done = (ok: string): PartnerState => {
  revalidatePath("/my-dashboard", "layout");
  return { ok };
};

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  fullName: z.string().trim().min(1, "Enter their name.").max(120),
  jobTitle: z.string().trim().max(120),
});

/** Invites an employee for THIS partner: always the Employee role, never anything higher. */
export async function inviteEmployee(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "create");
  if (!g.actor) return { error: g.error };
  const parsed = inviteSchema.safeParse({ email: str(fd, "email"), fullName: str(fd, "fullName"), jobTitle: str(fd, "jobTitle") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  try {
    const inv = await emp.inviteMyEmployee(g.actor, parsed.data);
    const mail = await sendMail(inviteEmail(inv.email, inv.name, inv.token, g.actor.fullName || g.actor.email));
    revalidatePath("/my-dashboard", "layout");
    return mail.ok ? { ok: `Invite sent to ${inv.email}.` } : { error: `${inv.email} was added, but the email couldn't be sent. Ask an admin to re-send the invite.` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Correct a shift of one of THEIR employees (a reason is required; the server checks the employee and the times again). */
export async function correctEmployeeShift(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("shiftId"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await shiftDal.correctShift(g.actor, id.data, { clockIn: str(fd, "clockIn"), clockOut: str(fd, "clockOut"), note: str(fd, "note") });
    return done("Shift corrected and logged.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Pay for one of THEIR employees. The server checks the employee, stream, country and project again. */
export async function addEmployeePay(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  try {
    await pay.addPayPlan(g.actor, payInputFromForm(fd));
    return done("Pay saved.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function stopEmployeePay(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("planId"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await pay.stopPayPlan(g.actor, id.data);
    return done("Pay stopped.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function markEmployeePayPaid(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("planId"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await pay.markProjectPayPaid(g.actor, id.data, str(fd, "paidDate") || undefined);
    return done("Marked paid.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function saveProject(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "create");
  if (!g.actor) return { error: g.error };
  const id = str(fd, "id");
  if (id && !uuid.safeParse(id).success) return { error: "That no longer exists." };
  try {
    if (id) await pp.renameMyProject(g.actor, id, str(fd, "name"));
    else await pp.createMyProject(g.actor, { streamId: Number(str(fd, "streamId")), name: str(fd, "name"), nicheId: str(fd, "nicheId"), subNicheId: str(fd, "subNicheId"), newSubNiche: str(fd, "newSubNiche"), ...leadFrom(fd), ...infoFrom(fd) });
    return done(id ? "Project saved." : "Project added.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** "Led by": a person on the team (or empty for the partner), or a typed name when "Someone else" was picked. */
function leadFrom(fd: FormData): { leadUserId: string | null; leadName: string | null } {
  const pick = str(fd, "leadUserId");
  if (pick === "__other") return { leadUserId: null, leadName: str(fd, "leadName") || null };
  return { leadUserId: pick || null, leadName: null };
}

/** The shared project details exactly as typed. The server checks and cleans them. */
function infoFrom(fd: FormData) {
  return {
    clientName: str(fd, "clientName"),
    websiteUrl: str(fd, "websiteUrl"),
    workNotes: str(fd, "workNotes"),
    status: str(fd, "status"),
    price: str(fd, "price"),
    priceCurrency: str(fd, "priceCurrency"),
    receivedOn: str(fd, "receivedOn"),
    dueOn: str(fd, "dueOn"),
    feePlatform: str(fd, "feePlatform"),
    feeWithdrawal: str(fd, "feeWithdrawal"),
    feeVat: str(fd, "feeVat"),
    feeOther: str(fd, "feeOther"),
    streamLabel: str(fd, "streamLabel"),
    kindLabel: str(fd, "kindLabel"),
  };
}

/** Client, website, status, price and "what we did" on one of THEIR projects. */
export async function saveProjectInfo(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await pp.setMyProjectInfo(g.actor, id.data, infoFrom(fd));
    return done("Project details saved.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Remove one of THEIR saved "add your own" entries from their lists (it is hidden, never deleted). */
export async function removeSavedOption(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("optionId"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await pinfo.archiveMyOption(g.actor, id.data);
    return done("Removed from your saved list.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** The kind of work (niche and sub-category, including one the partner types in) and the lead. */
export async function saveProjectKind(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await pp.setMyProjectDetails(g.actor, id.data, { nicheId: str(fd, "nicheId"), subNicheId: str(fd, "subNicheId"), newSubNiche: str(fd, "newSubNiche"), ...leadFrom(fd) });
    return done("Saved.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Team visible and who is on the project, saved together. */
export async function saveProjectTeam(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  const people = z.array(z.string().uuid()).max(500).safeParse(fd.getAll("employeeIds"));
  if (!id.success || !people.success) return { error: "That no longer exists." };
  try {
    await pp.setMyProjectTeamVisible(g.actor, id.data, fd.get("teamVisible") === "on");
    await pp.setMyProjectMembers(g.actor, id.data, people.data);
    return done("Project team saved.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function setProjectActive(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    const active = fd.get("active") === "true";
    await pp.setMyProjectActive(g.actor, id.data, active);
    return done(active ? "Project restored." : "Project archived.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** The document on an expense form (an invoice or receipt), if one was chosen. The server checks its type and size again. */
async function documentFrom(fd: FormData, userId: string): Promise<{ name: string; bytes: Buffer } | undefined> {
  const f = fd.get("attachment");
  if (!f || typeof f === "string" || f.size === 0) return undefined;
  const rl = limiters.uploadPerUser.hit(userId);
  if (!rl.ok) throw new RuleError(slowDown("uploads", rl.retryAfterSec));
  return { name: f.name, bytes: Buffer.from(await f.arrayBuffer()) };
}

/** Makes a simple bill (PDF) for one of THEIR expenses and keeps it with the expense. */
export async function makeExpenseBill(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    const r = await w.generateMyExpenseBill(g.actor, id.data);
    return done(`Bill ${r.billNumber} created.`);
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function saveExpense(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "create");
  if (!g.actor) return { error: g.error };
  const id = str(fd, "id");
  if (id && !uuid.safeParse(id).success) return { error: "That no longer exists." };
  const input = {
    expenseDate: str(fd, "expenseDate"),
    category: str(fd, "category"),
    vendor: str(fd, "vendor"),
    description: str(fd, "description"),
    amount: str(fd, "amount"),
    currency: str(fd, "currency"),
    fxRate: str(fd, "fxRate") || "1",
    isRecurring: fd.get("isRecurring") === "on",
    countryCode: str(fd, "countryCode") || null,
    streamId: str(fd, "streamId") || null,
    projectId: str(fd, "projectId") || null,
  };
  try {
    const doc = await documentFrom(fd, g.actor.userId);
    if (id) await w.updateMyExpense(g.actor, id, input, doc);
    else await w.createMyExpense(g.actor, input, doc);
    return done(id ? "Expense saved." : "Expense added.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function archiveExpense(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await w.archiveMyExpense(g.actor, id.data);
    return done("Expense archived.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function saveSubscription(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "create");
  if (!g.actor) return { error: g.error };
  const id = str(fd, "id");
  if (id && !uuid.safeParse(id).success) return { error: "That no longer exists." };
  const input = {
    vendor: str(fd, "vendor"),
    category: str(fd, "category"),
    description: str(fd, "description"),
    amount: str(fd, "amount"),
    currency: str(fd, "currency"),
    fxRate: str(fd, "fxRate") || "1",
    billingCycle: (str(fd, "billingCycle") || "monthly") as "monthly",
    nextDueDate: str(fd, "nextDueDate"),
    reminderDays: str(fd, "reminderDays") || "3",
    paidFrom: str(fd, "paidFrom"),
    countryCode: str(fd, "countryCode") || null,
    streamId: str(fd, "streamId") || null,
  };
  try {
    if (id) await w.updateMySubscription(g.actor, id, input);
    else await w.createMySubscription(g.actor, input);
    return done(id ? "Subscription saved." : "Subscription added.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function markSubscriptionPaid(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    const r = await w.markMySubscriptionPaid(g.actor, id.data, { paidDate: str(fd, "paidDate") || undefined });
    return done(r.nextDueDate ? `Marked paid. Next due ${r.nextDueDate}.` : "Marked paid. This one-off subscription is now complete.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function archiveSubscription(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await w.archiveMySubscription(g.actor, id.data);
    return done("Subscription archived.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function saveTask(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "create");
  if (!g.actor) return { error: g.error };
  const id = str(fd, "id");
  if (id && !uuid.safeParse(id).success) return { error: "That no longer exists." };
  const input = {
    title: str(fd, "title"),
    description: str(fd, "description"),
    status: (str(fd, "status") || "todo") as "todo",
    priority: (str(fd, "priority") || "medium") as "medium",
    dueDate: str(fd, "dueDate") || null,
    streamId: str(fd, "streamId"),
    projectId: str(fd, "projectId") || null,
    assigneeId: str(fd, "assigneeId") || null,
  };
  try {
    if (id) await w.updateMyTask(g.actor, id, input);
    else await w.createMyTask(g.actor, input);
    return done(id ? "Task saved." : "Task added.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function archiveTask(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await w.archiveMyTask(g.actor, id.data);
    return done("Task archived.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Taxes and fees on one of THEIR payments (their stream and country only; the server checks it again). */
export async function saveDeductions(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("entryId"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await ded.setDeductions(g.actor, id.data, deductionItemsFromForm(fd));
    return done("Taxes and fees saved.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** A partner's own income. The server checks stream, country and project again, and never takes a representative. */
export async function saveIncome(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", str(fd, "id") ? "edit" : "create");
  if (!g.actor) return { error: g.error };
  const id = str(fd, "id");
  if (id && !uuid.safeParse(id).success) return { error: "That no longer exists." };
  const status = str(fd, "status");
  const input = {
    entryDate: str(fd, "entryDate"),
    streamId: str(fd, "streamId"),
    countryCode: str(fd, "countryCode"),
    client: str(fd, "client"),
    description: str(fd, "description"),
    amount: str(fd, "amount"),
    currency: str(fd, "currency"),
    fxRate: str(fd, "fxRate") || "1",
    invoiceRef: str(fd, "invoiceRef"),
    status: (status === "paid" || status === "overdue" ? status : "pending") as "pending",
    projectId: str(fd, "projectId") || null,
    notes: str(fd, "notes"),
  };
  try {
    const doc = await documentFrom(fd, g.actor.userId);
    if (id) await inc.updateMyIncome(g.actor, id, input, doc);
    else await inc.createMyIncome(g.actor, input, doc);
    return done(id ? "Income saved." : "Income added.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Log or correct one of THEIR outreach entries. Always as themselves, never in a campaign; the server checks the stream again. */
export async function saveActivity(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", str(fd, "id") ? "edit" : "create");
  if (!g.actor) return { error: g.error };
  const id = str(fd, "id");
  if (id && !uuid.safeParse(id).success) return { error: "That no longer exists." };
  const input = {
    streamId: str(fd, "streamId"),
    occurredAt: str(fd, "occurredAt"),
    channel: str(fd, "channel") as "email",
    outcome: str(fd, "outcome") as "no_response",
    contactName: str(fd, "contactName"),
    contactCompany: str(fd, "contactCompany"),
    dealValue: str(fd, "dealValue"),
    dealCurrency: str(fd, "dealCurrency"),
    dealFxRate: str(fd, "dealFxRate"),
    notes: str(fd, "notes"),
  };
  try {
    if (id) await mk.updateMyActivity(g.actor, id, input);
    else await mk.createMyActivity(g.actor, input);
    return done(id ? "Outreach saved." : "Outreach logged.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Choose what currency to SHOW figures in (display only; stored amounts stay in the base currency). The rate is typed by the person. */
export async function setDisplayCurrency(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "view");
  if (!g.actor) return { error: g.error };
  const currency = str(fd, "currency").trim().toUpperCase();
  const perBase = parsePerBase(str(fd, "perBase"));
  if (!/^[A-Z]{3}$/.test(currency)) return { error: "Choose a currency." };
  if (!perBase) return { error: "Type how many of that currency 1 base currency is worth, for example 277.5." };
  (await cookies()).set(DISPLAY_COOKIE, serializeDisplay({ currency, perBase }), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  return done(`Now showing ${currency}.`);
}

/** Go back to showing the base currency. */
export async function clearDisplayCurrency(_prev: PartnerState, _fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "view");
  if (!g.actor) return { error: g.error };
  (await cookies()).set(DISPLAY_COOKIE, "XXX:1", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  return done("Back to the base currency.");
}

/** "Payment received" on a project: a paid income entry. The server checks the project, country and amount again. */
export async function recordPayment(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "create");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  if (!id.success) return { error: "That no longer exists." };
  try {
    await recordProjectPayment(g.actor, id.data, { amount: str(fd, "amount"), date: str(fd, "date"), countryCode: str(fd, "countryCode"), status: str(fd, "status") });
    return done(str(fd, "status") === "pending" ? "Saved as due." : "Saved as paid.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Switch one project payment between paid and due. */
export async function setPaymentStatus(_prev: PartnerState, fd: FormData): Promise<PartnerState> {
  const g = await actorWithPerm("stream_partner", "edit");
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(fd.get("id"));
  const entry = uuid.safeParse(fd.get("entryId"));
  if (!id.success || !entry.success) return { error: "That no longer exists." };
  try {
    await setProjectPaymentStatus(g.actor, id.data, entry.data, str(fd, "paid") === "1");
    return done("Payment updated.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
