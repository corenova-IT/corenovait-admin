import "server-only";
import { myDashboard, type StreamFigures } from "./partner-dashboard";
import { myProjects, type MyProject } from "./partner-projects";
import type { Actor } from "./guard";
import { partnerScope } from "./scope";
import { myAssignments } from "./stream-partners";

/**
 * "My streams": each stream a Partner runs, with its countries, money and projects in one place. It only joins what
 * their dashboard and projects page already show, each read through lib/dal/scope.ts, so nothing new can leak.
 */
export type MyStream = { id: number; name: string; figures: StreamFigures | null; projects: MyProject[] };
export type MyStreams = { baseCurrency: string; hasData: boolean; countries: Array<{ code: string; name: string }>; streams: MyStream[] };

export async function myStreams(actor: Actor): Promise<MyStreams> {
  const scope = partnerScope(actor);
  const [mine, d, projects] = await Promise.all([myAssignments(actor), myDashboard(actor), scope.hasData ? myProjects(actor) : Promise.resolve([] as MyProject[])]);
  return {
    baseCurrency: d.baseCurrency,
    hasData: scope.hasData,
    countries: mine.countries,
    streams: mine.streams.map((s) => ({ id: s.id, name: s.name, figures: d.perStream.find((f) => f.streamId === s.id) ?? null, projects: projects.filter((p) => p.streamId === s.id) })),
  };
}
