"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actorForAction, errorMessage } from "@/lib/auth/session";
import { recordProjectPayment, setProjectPaymentStatus } from "@/lib/dal/project-payment";
import * as projects from "@/lib/dal/projects";

/** Owner-only. The data-access layer checks "owner + two-factor done" again on every call. */
export type ProjectState = { ok?: string; error?: string };

const uuid = z.string().uuid();
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const done = (ok: string): ProjectState => {
  revalidatePath("/streams", "layout");
  revalidatePath("/transactions");
  return { ok };
};
const bad = (what: string): ProjectState => ({ error: `${what} couldn't be found. Refresh and try again.` });

/** Checked before the form is even read, so a refused request learns nothing about what the form should hold. */
async function ownerOnly() {
  const g = await actorForAction();
  if (!g.actor) return g;
  if (!g.actor.isOwner) return { error: "Only the owner can do that." };
  return g;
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
    leadName: str(fd, "leadName"),
  };
}

export async function saveProject(_prev: ProjectState, fd: FormData): Promise<ProjectState> {
  const g = await ownerOnly();
  if (!g.actor) return { error: g.error };
  const id = str(fd, "id");
  try {
    if (id) {
      if (!uuid.safeParse(id).success) return bad("That project");
      await projects.renameProject(g.actor, id, str(fd, "name"));
      await projects.setProjectInfo(g.actor, id, infoFrom(fd));
      return done("Project saved.");
    }
    await projects.createProject(g.actor, { streamId: Number(str(fd, "streamId")), name: str(fd, "name"), ...infoFrom(fd) });
    return done("Project added.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function setProjectActive(_prev: ProjectState, fd: FormData): Promise<ProjectState> {
  const g = await ownerOnly();
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(str(fd, "id"));
  if (!id.success) return bad("That project");
  try {
    const active = str(fd, "active") === "1";
    await projects.setProjectActive(g.actor, id.data, active);
    return done(active ? "Project switched on." : "Project switched off.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function deleteProject(_prev: ProjectState, fd: FormData): Promise<ProjectState> {
  const g = await ownerOnly();
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(str(fd, "id"));
  if (!id.success) return bad("That project");
  try {
    await projects.deleteProject(g.actor, id.data);
    return done("Project deleted.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** The partners on a project and each one's share. Rows come as parallel repId / percent fields; blank rows are skipped. */
export async function savePartners(_prev: ProjectState, fd: FormData): Promise<ProjectState> {
  const g = await ownerOnly();
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(str(fd, "id"));
  if (!id.success) return bad("That project");
  const reps = fd.getAll("repId").map((v) => (typeof v === "string" ? v : ""));
  const pcts = fd.getAll("percent").map((v) => (typeof v === "string" ? v : ""));
  const shares = reps.map((representativeId, i) => ({ representativeId, percent: pcts[i] ?? "" })).filter((s) => s.representativeId !== "");
  try {
    const r = await projects.setProjectPartners(g.actor, id.data, shares, { applyToExisting: fd.get("applyToExisting") === "on" });
    const applied = r.entriesUpdated > 0 ? ` Applied to ${r.entriesUpdated} existing ${r.entriesUpdated === 1 ? "entry" : "entries"}.` : "";
    return done(`${shares.length ? "Partners saved." : "No partners on this project."}${applied}`);
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** The checked people are the ones who can NOT see the project's money. */
export async function saveHiddenFrom(_prev: ProjectState, fd: FormData): Promise<ProjectState> {
  const g = await ownerOnly();
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(str(fd, "id"));
  if (!id.success) return bad("That project");
  const ids = fd.getAll("userId").filter((v): v is string => typeof v === "string");
  if (!ids.every((v) => uuid.safeParse(v).success)) return bad("One of those people");
  try {
    await projects.setProjectHiddenFrom(g.actor, id.data, ids);
    return done(ids.length ? `Hidden from ${ids.length} ${ids.length === 1 ? "person" : "people"}.` : "Visible to everyone with access.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function recordPayment(_prev: ProjectState, fd: FormData): Promise<ProjectState> {
  const g = await ownerOnly();
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(str(fd, "id"));
  if (!id.success) return bad("That project");
  try {
    await recordProjectPayment(g.actor, id.data, { amount: str(fd, "amount"), date: str(fd, "date"), countryCode: str(fd, "countryCode"), status: str(fd, "status") });
    revalidatePath("/", "layout");
    return done(str(fd, "status") === "pending" ? "Saved as due." : "Saved as paid.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function setPaymentStatus(_prev: ProjectState, fd: FormData): Promise<ProjectState> {
  const g = await ownerOnly();
  if (!g.actor) return { error: g.error };
  const id = uuid.safeParse(str(fd, "id"));
  const entry = uuid.safeParse(str(fd, "entryId"));
  if (!id.success || !entry.success) return bad("That payment");
  try {
    await setProjectPaymentStatus(g.actor, id.data, entry.data, str(fd, "paid") === "1");
    revalidatePath("/", "layout");
    return done("Payment updated.");
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
