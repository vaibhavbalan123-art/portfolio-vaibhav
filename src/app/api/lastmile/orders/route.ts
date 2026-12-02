import { NextResponse } from "next/server";
import {
  getStore,
  parseFilters,
  getOrdersPage,
  type OrdersSortField,
} from "@/lib/lastmile/store";
import { STATUS_LABELS, type OrderStatus } from "@/lib/lastmile/types";

export const dynamic = "force-dynamic";

/**
 * L-10 — parameter validation. The whitelist mirrors the OrdersSortField
 * union exactly (the UI's sortable columns are all in it, so no legitimate
 * request is rejected); page/pageSize must be plain integers ("1.5"/"abc" →
 * 400, range clamping stays in getOrdersPage); statuses are validated
 * TOKEN-WISE because the UI sends multi-value filters comma-separated.
 */
const SORT_FIELDS: readonly OrdersSortField[] = [
  "orderDate",
  "customer",
  "hub",
  "zone",
  "orderValue",
  "status",
  "dispatchTime",
  "deliveryTime",
  "orderNumber",
];
const STATUS_IDS: readonly OrderStatus[] = Object.keys(STATUS_LABELS) as OrderStatus[];
const SEARCH_MAX = 80; // L-16: cap free-text search length

const badRequest = (error: string) =>
  NextResponse.json({ ok: false, error }, { status: 400 });

export async function GET(req: Request) {
  const url = new URL(req.url);
  const p = url.searchParams;

  const sortParam = p.get("sort")?.trim() || undefined;
  if (sortParam && !SORT_FIELDS.includes(sortParam as OrdersSortField)) {
    return badRequest(`Invalid sort field "${sortParam}".`);
  }

  // Empty strings keep the pre-existing defaults (Number("") || 1 === 1).
  const pageParam = p.get("page");
  if (pageParam != null && pageParam.trim() !== "" && !Number.isInteger(Number(pageParam))) {
    return badRequest("page must be an integer.");
  }
  const pageSizeParam = p.get("pageSize");
  if (
    pageSizeParam != null &&
    pageSizeParam.trim() !== "" &&
    !Number.isInteger(Number(pageSizeParam))
  ) {
    return badRequest("pageSize must be an integer.");
  }

  const statusesParam = p.get("statuses");
  if (statusesParam != null) {
    const tokens = statusesParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const unknown = tokens.filter((t) => !STATUS_IDS.includes(t as OrderStatus));
    if (unknown.length > 0) {
      return badRequest(`Unknown order status: ${unknown.join(", ")}.`);
    }
  }

  // L-16: bound free-text search so query strings cannot grow unbounded.
  const searchParam = p.get("search");
  if (searchParam != null && searchParam.length > SEARCH_MAX) {
    return badRequest(`search must be at most ${SEARCH_MAX} characters.`);
  }

  const st = await getStore();
  const f = parseFilters(url);
  const page = getOrdersPage(st, {
    ...f,
    page: Number(p.get("page") ?? 1) || 1,
    pageSize: Number(p.get("pageSize") ?? 10) || 10,
    sort: (p.get("sort") as OrdersSortField) || "orderDate",
    dir: (p.get("dir") as "asc" | "desc") || "desc",
  });
  return NextResponse.json(page);
}
