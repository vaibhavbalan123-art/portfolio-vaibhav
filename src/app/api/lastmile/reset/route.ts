import { NextResponse } from "next/server";
import { resetDemoStore } from "@/lib/lastmile/store";
import { clientIp, hashIp, rateLimit } from "@/lib/rate-limit";
import {
  getDemoSessionId,
  newDemoSessionId,
  demoSessionCookie,
} from "@/lib/demo-session";

export const dynamic = "force-dynamic";

/**
 * POST /api/lastmile/reset — public demo reset.
 *
 * Default scope: the calling visitor's OWN persisted actions (cookie-
 * attributed anonymous session), so one visitor's reset doesn't wipe the
 * shared board for everyone else. `?all=1` (owner/QA) clears every visitor's
 * actions. Either way the in-memory dataset cell is dropped and the pristine
 * deterministic simulation rebuilds with the surviving events replayed.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  const key = `lastmile-reset:${hashIp(ip) ?? ip ?? "unknown"}`;
  const rl = rateLimit(key, 3, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Reset requested too often. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const url = new URL(req.url);
  const all = url.searchParams.get("all") === "1";

  // Board-wide reset (`?all=1`) wipes EVERY visitor's persisted actions.
  // It exists for the owner/QA only and is now gated: when
  // LASTMILE_ADMIN_TOKEN is configured, a matching `x-reset-token` header
  // is required; when it is not configured, board-wide reset is refused
  // entirely (visitors can always reset their OWN actions instead).
  if (all) {
    const token = process.env.LASTMILE_ADMIN_TOKEN;
    const provided = req.headers.get("x-reset-token");
    if (!token || provided !== token) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Board-wide reset requires the owner token (x-reset-token header). Use a session-scoped reset instead.",
        },
        { status: 403 }
      );
    }
  }

  const sessionId = getDemoSessionId(req) ?? newDemoSessionId();
  const headers = { "Set-Cookie": demoSessionCookie(sessionId) };

  try {
    const { deletedEvents, scope } = await resetDemoStore({ all, sessionId });
    return NextResponse.json(
      {
        ok: true,
        deletedEvents,
        scope,
        resetAt: new Date().toISOString(),
      },
      { headers }
    );
  } catch (err) {
    console.error("[api/lastmile/reset] failed:", err);
    return NextResponse.json(
      { ok: false, error: "Reset failed. Please try again." },
      { status: 500 }
    );
  }
}
