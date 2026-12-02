import { NextResponse } from "next/server";
import {
  getStore,
  parseFilters,
  getHubMetrics,
  getZoneMetrics,
} from "@/lib/lastmile/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const st = await getStore();
  const f = parseFilters(new URL(req.url));
  return NextResponse.json({
    hubs: getHubMetrics(st, f),
    zones: getZoneMetrics(st, f),
  });
}
