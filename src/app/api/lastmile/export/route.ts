import { getStore, parseFilters, buildCsv } from "@/lib/lastmile/store";
import { DEMO_DISCLAIMER } from "@/lib/lastmile/types";
import { clientIp, hashIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** L-16: CSV export rate limit per client IP (same keying as the ops routes). */
const EXPORT_LIMIT = 10;
const EXPORT_WINDOW_MS = 60_000;

export async function GET(req: Request) {
  const ip = clientIp(req);
  const rl = rateLimit(
    `lastmile-export:${hashIp(ip) ?? ip ?? "unknown"}`,
    EXPORT_LIMIT,
    EXPORT_WINDOW_MS
  );
  if (!rl.ok) {
    return new Response(
      JSON.stringify({ ok: false, error: "Too many exports. Please try again shortly." }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

  const st = await getStore();
  const f = parseFilters(new URL(req.url));
  const csv = buildCsv(st, f);
  // The dataset's timestamps are IST — stamp the filename with the current
  // IST date, not the server's UTC date (they disagree between 00:00 and
  // 05:30 IST).
  const MINUTE = 60_000;
  const stamp = new Date(Date.now() + 5.5 * 60 * MINUTE).toISOString().slice(0, 10);
  return new Response(`${csv}\n# ${DEMO_DISCLAIMER}\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lastmile-orders-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
