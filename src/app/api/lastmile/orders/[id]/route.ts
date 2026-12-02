import { NextResponse } from "next/server";
import { getStore, getOrderDetail } from "@/lib/lastmile/store";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let decoded: string;
  try {
    decoded = decodeURIComponent(id);
  } catch {
    // Malformed percent-encoding (e.g. "ORD-%zz") — a client input problem,
    // not a server fault: answer 400 instead of an unhandled 500.
    return NextResponse.json(
      { error: `Malformed order id: ${id}` },
      { status: 400 }
    );
  }
  const st = await getStore();
  const order = getOrderDetail(st, decoded);
  if (!order) {
    return NextResponse.json({ error: `Order ${id} not found` }, { status: 404 });
  }
  return NextResponse.json(order);
}
