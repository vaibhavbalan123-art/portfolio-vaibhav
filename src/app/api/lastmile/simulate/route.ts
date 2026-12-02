import { NextResponse } from "next/server";
import { getStore, simulateNewOrders } from "@/lib/lastmile/store";
import { clientIp, hashIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Live-inject rate limit per client IP. */
const SIMULATE_LIMIT = 10;
const SIMULATE_WINDOW_MS = 60_000;

/**
 * POST /api/lastmile/simulate — injects fresh "just placed" orders into the
 * simulated dataset so the dispatch board always has a live cohort to work.
 *
 * Body: { count: number } — a required integer, 1..20 (L-15: non-numeric or
 * fractional counts are rejected with 400 instead of silently defaulting).
 * The injected orders exist in memory for the current simulated day only
 * (they vanish on the next dataset rebuild — the UI toast says so).
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = rateLimit(
    `lastmile-simulate:${hashIp(ip) ?? ip ?? "unknown"}`,
    SIMULATE_LIMIT,
    SIMULATE_WINDOW_MS
  );
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many simulate requests. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: { count?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body is fine */
  }
  // L-15: count must be an explicit integer in 1..20. Missing/non-numeric/
  // fractional values are a client bug — reject with 400 rather than
  // defaulting (the old `Math.floor` + default-5 path hid bad payloads and
  // even accepted {count: 2.5} as 2).
  const raw = Number(body.count);
  if (!Number.isInteger(raw) || raw < 1 || raw > 20) {
    return NextResponse.json(
      { ok: false, error: "count must be an integer between 1 and 20" },
      { status: 400 }
    );
  }
  const count = raw;

  try {
    const st = await getStore();
    const { created } = simulateNewOrders(st, count);
    return NextResponse.json({
      ok: true,
      created: created.length,
      orders: created.map((o) => ({ id: o.id, status: o.status })),
      note: "Injected into the live simulated day — not persisted across dataset rebuilds.",
    });
  } catch (err) {
    console.error("[api/lastmile/simulate] failed:", err);
    return NextResponse.json(
      { ok: false, error: "Simulation failed. Please try again." },
      { status: 500 }
    );
  }
}
