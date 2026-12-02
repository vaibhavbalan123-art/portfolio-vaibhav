import { NextResponse } from "next/server";
import { getStore, getMeta } from "@/lib/lastmile/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const st = await getStore();
  return NextResponse.json(getMeta(st));
}
