import { NextResponse } from "next/server";
import { getStore, parseFilters, getDispatchBoard } from "@/lib/lastmile/store";
import { assignRider, changeStatus } from "@/lib/lastmile/store";
import type { OrderStatus } from "@/lib/lastmile/types";
import { clientIp, hashIp, rateLimit } from "@/lib/rate-limit";
import {
  getDemoSessionId,
  newDemoSessionId,
  demoSessionCookie,
} from "@/lib/demo-session";

export const dynamic = "force-dynamic";

/** Mutations allowed per client IP per minute on the shared demo board. */
const MUTATION_LIMIT = 30;
const MUTATION_WINDOW_MS = 60_000;

export async function GET(req: Request) {
  const st = await getStore();
  const f = parseFilters(new URL(req.url));
  return NextResponse.json(getDispatchBoard(st, f));
}

export async function POST(req: Request) {
  // The board is a shared demo: cap mutations per visitor so one session
  // cannot flood the persisted ops log for everyone else. A visitor can
  // always restore their own actions via POST /api/lastmile/reset.
  const ip = clientIp(req);
  const rl = rateLimit(
    `lastmile-mutate:${hashIp(ip) ?? ip ?? "unknown"}`,
    MUTATION_LIMIT,
    MUTATION_WINDOW_MS
  );
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many demo actions. Please slow down or reset the demo." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: {
    action?: string;
    orderId?: string;
    riderId?: string;
    status?: OrderStatus;
    reason?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.orderId) {
    return NextResponse.json({ ok: false, error: "orderId is required" }, { status: 400 });
  }

  // Anonymous session attribution — lets the visitor undo their own actions.
  const sessionId = getDemoSessionId(req) ?? newDemoSessionId();
  const headers = { "Set-Cookie": demoSessionCookie(sessionId) };

  if (body.action === "assign") {
    if (!body.riderId) {
      return NextResponse.json(
        { ok: false, error: "riderId is required" },
        { status: 400, headers }
      );
    }
    const result = await assignRider(body.orderId, body.riderId, sessionId);
    // Unknown order/rider ids are client input problems → 404 (consistent
    // with GET /orders/[id]); validation failures stay 400.
    return NextResponse.json(result, {
      status: result.ok ? 200 : result.notFound ? 404 : 400,
      headers,
    });
  }

  if (body.action === "status") {
    if (!body.status) {
      return NextResponse.json(
        { ok: false, error: "status is required" },
        { status: 400, headers }
      );
    }
    const result = await changeStatus(body.orderId, body.status, body.reason, sessionId);
    return NextResponse.json(result, {
      status: result.ok ? 200 : result.notFound ? 404 : 400,
      headers,
    });
  }

  return NextResponse.json(
    { ok: false, error: "action must be 'assign' or 'status'" },
    { status: 400, headers }
  );
}
