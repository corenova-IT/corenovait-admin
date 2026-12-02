import { NextResponse } from "next/server";
import { getSessionState } from "@/lib/auth/session";
import { AccessDenied, RuleError } from "@/lib/dal/guard";
import { exportMyFigures } from "@/lib/dal/partner-reports";
import { limiters, slowDown } from "@/lib/rate-limit";

/**
 * A Partner's own figures as a CSV file:
 *   /api/my-dashboard/export?kind=income|expenses|projects&from=2026-01-01&to=2026-12-31
 * Needs the partner's export action, only ever contains their own streams and countries, and is logged.
 */
export async function GET(request: Request) {
  const s = await getSessionState();
  if (s.status !== "ok") return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const rl = limiters.exportPerUser.hit(s.actor.userId);
  if (!rl.ok) return NextResponse.json({ error: slowDown("downloads", rl.retryAfterSec) }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  try {
    const out = await exportMyFigures(s.actor, Object.fromEntries(new URL(request.url).searchParams));
    return new NextResponse(out.csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${out.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AccessDenied) return NextResponse.json({ error: e.message }, { status: 403 });
    if (e instanceof RuleError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
