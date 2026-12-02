import { NextResponse } from "next/server";
import { getStore, parseFilters, getRiderMetrics } from "@/lib/lastmile/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const st = await getStore();
  const f = parseFilters(new URL(req.url));
  return NextResponse.json({ riders: getRiderMetrics(st, f) });
}
