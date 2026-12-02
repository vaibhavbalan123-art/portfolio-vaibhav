"use client";

/**
 * Orders tab — searchable, sortable, paginated order explorer with inline
 * data-quality flags (duplicate records, missing timestamps) and a detail
 * dialog with the full journey tracker.
 */

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Search,
  X,
} from "lucide-react";
import { downloadOrdersCsv, useOrders } from "../api";
import { useApiFilters, useFilters } from "../filter-store";
import type { OrdersSort } from "../api-types";
import {
  EmptyState,
  ErrorState,
  LmCard,
  LoadingBlock,
  PaymentBadge,
  SectionHeader,
  Spinner,
  StatusBadge,
} from "../ui";
import { fmtDateTime, fmtINR, fmtNumber } from "../format";

/* ------------------------------- column defs ------------------------------ */

interface ColDef {
  id: string;
  label: string;
  sort?: OrdersSort;
}

const COLUMNS: ColDef[] = [
  { id: "orderNumber", label: "Order ID", sort: "orderNumber" },
  { id: "orderDate", label: "Order Date", sort: "orderDate" },
  { id: "customer", label: "Customer", sort: "customer" },
  { id: "hub", label: "Hub", sort: "hub" },
  { id: "zone", label: "Delivery Zone", sort: "zone" },
  { id: "products", label: "Products" },
  { id: "orderValue", label: "Order Value", sort: "orderValue" },
  { id: "rider", label: "Rider" },
  { id: "status", label: "Order Status", sort: "status" },
  { id: "payment", label: "Payment" },
  { id: "dispatchTime", label: "Dispatch Time", sort: "dispatchTime" },
  { id: "deliveryTime", label: "Delivery Time", sort: "deliveryTime" },
  { id: "sla", label: "SLA" },
];

/** Compact pagination: 1 / total and up to 5 pages around current, with ellipsis. */
function pageItems(current: number, total: number): (number | "ellipsis")[] {
  const cur = Math.min(Math.max(1, current), Math.max(1, total));
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const wanted = new Set<number>([1, total]);
  for (let p = cur - 2; p <= cur + 2; p++) {
    if (p >= 1 && p <= total) wanted.add(p);
  }
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: (number | "ellipsis")[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev > 1) out.push("ellipsis");
    out.push(p);
    prev = p;
  }
  return out;
}

function SlaChip({ met }: { met: boolean | null }) {
  if (met == null) {
    return <span className="text-[var(--text-dim)]">—</span>;
  }
  if (met) {
    return (
      <span
        className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide"
        style={{ background: "#10b9811a", color: "#34d399" }}
      >
        MET
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide"
      style={{ background: "#ef44441a", color: "#f87171" }}
    >
      LATE
    </span>
  );
}

/* ------------------------------ main component ---------------------------- */

export function OrdersTab({ onOpenOrder }: { onOpenOrder: (orderId: string) => void }) {
  const filters = useApiFilters();
  const theme = useFilters((s) => s.theme);
  const hubs = useFilters((s) => s.hubs);
  const zones = useFilters((s) => s.zones);
  const statuses = useFilters((s) => s.statuses);

  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [sort, setSort] = React.useState<OrdersSort>("orderDate");
  const [dir, setDir] = React.useState<"asc" | "desc">("desc");
  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState<string | null>(null);

  // Debounced search commit (300ms). The state update happens inside the
  // timer callback — never synchronously during the effect body.
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch((prev) => (prev === searchInput ? prev : searchInput));
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Changing search / page size / global filters resets pagination. This is
  // a render-phase adjustment (React's "storing information from previous
  // renders" pattern) — no setState inside an effect body.
  const [prevResetKey, setPrevResetKey] = React.useState("");
  const resetKey = `${search}|${pageSize}|${hubs?.join(",") ?? ""}|${zones?.join(",") ?? ""}|${statuses?.join(",") ?? ""}`;
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    if (page !== 1) setPage(1);
  }

  const query = useOrders(filters, { page, pageSize, sort, dir, search });
  const { data, isPending, isFetching, isError, error, refetch } = query;

  // Clamp the page if the result set shrank (e.g. filters narrowed) — also a
  // render-phase adjustment keyed on the previous total.
  const totalPages = data?.totalPages ?? 1;
  const [prevTotalPages, setPrevTotalPages] = React.useState<number | null>(null);
  if (prevTotalPages !== totalPages) {
    setPrevTotalPages(totalPages);
    if (data && data.totalPages > 0 && page > data.totalPages) setPage(data.totalPages);
  }

  const toggleSort = (c: ColDef) => {
    if (!c.sort) return;
    if (sort === c.sort) {
      setDir(dir === "asc" ? "desc" : "asc");
    } else {
      setSort(c.sort);
      setDir(c.sort === "orderDate" ? "desc" : "asc");
    }
  };

  const onExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await downloadOrdersCsv({ ...filters, search: search || undefined });
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const dimmed = isFetching && !isPending;

  return (
    <section aria-label="Order management">
      <SectionHeader
        eyebrow="Order Management"
        title="Order explorer"
        desc="Search, sort, filter and inspect every order in the simulated feed. Data-quality exceptions (duplicate records, missing timestamps) are flagged inline."
      />

      <LmCard>
        {/* ------------------------------ toolbar ----------------------------- */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-dim)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by Order ID or customer…"
              aria-label="Search orders"
              className="h-11 w-full rounded-lg border bg-[var(--surface-soft)] pl-9 pr-9 text-xs text-[var(--text-strong)] outline-none placeholder:text-[var(--text-dim)] sm:h-9 [&::-webkit-search-cancel-button]:hidden"
              style={{ borderColor: "var(--line)" }}
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-dim)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-strong)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            aria-label="Rows per page"
            className="h-11 rounded-lg border bg-[var(--surface-soft)] px-2.5 text-xs text-[var(--text-mid)] outline-none sm:h-9"
            style={{ borderColor: "var(--line)", colorScheme: theme }}
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              onExport();
            }}
            disabled={exporting}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-70"
            style={{ background: "linear-gradient(135deg,#ef4444,#f97316)" }}
          >
            {exporting ? (
              <Spinner className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {exporting ? "Exporting…" : "Export CSV"}
          </button>
          {exportError ? (
            <span className="text-[11px] text-red-400" role="alert">
              {exportError}
            </span>
          ) : null}

          <span className="ml-auto text-[11px] text-[var(--text-dim)]" aria-live="polite">
            {fmtNumber(data?.total ?? 0)} orders · page {data?.page ?? page}/{data?.totalPages ?? 1}
          </span>
        </div>

        {/* ------------------------------- table ------------------------------ */}
        {isPending ? (
          <LoadingBlock rows={8} />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : "Unable to load orders."}
            onRetry={() => {
              refetch();
            }}
          />
        ) : data && data.total === 0 ? (
          <EmptyState
            title="No orders match your filters"
            hint="Try widening the date window or clearing status/hub/zone filters"
            icon={<ClipboardList className="h-7 w-7" aria-hidden="true" />}
          />
        ) : (
          <div className="lm-scroll overflow-x-auto rounded-xl border" style={{ borderColor: "var(--line)" }}>
            <table
              className={`lm-table min-w-[1100px] transition-opacity ${dimmed ? "pointer-events-none opacity-60" : ""}`}
            >
              <caption className="sr-only">
                Orders list with sortable columns; activate a row to open the order detail dialog
              </caption>
              <thead>
                <tr>
                  {COLUMNS.map((c) => {
                    const active = c.sort != null && sort === c.sort;
                    return (
                      <th
                        key={c.id}
                        scope="col"
                        className={c.sort ? "lm-th-sortable" : undefined}
                        aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}
                      >
                        {c.sort ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 uppercase tracking-[0.06em]"
                            onClick={() => toggleSort(c)}
                          >
                            {c.label}
                            {active ? (
                              <span aria-hidden="true" className="text-[var(--accent)]">
                                {dir === "asc" ? "▲" : "▼"}
                              </span>
                            ) : null}
                          </button>
                        ) : (
                          c.label
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr
                    key={row.id}
                    tabIndex={0}
                    onClick={() => onOpenOrder(row.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenOrder(row.id);
                      }
                    }}
                    className="cursor-pointer"
                    aria-label={`View details for order ${row.orderNumber}`}
                  >
                    <td>
                      <span className="font-medium text-[var(--text-strong)]">{row.orderNumber}</span>
                      {row.isDuplicate ? (
                        <span
                          className="lm-badge ml-1.5 align-middle"
                          style={{ background: "#f59e0b1a", color: "#fbbf24" }}
                        >
                          Duplicate
                        </span>
                      ) : null}
                    </td>
                    <td className="tabular-nums">{fmtDateTime(row.orderDate)}</td>
                    <td>{row.customer}</td>
                    <td>{row.hub}</td>
                    <td>{row.zone}</td>
                    <td>
                      <div>
                        <span className="text-[var(--text-mid)]">
                          {row.itemCount} item{row.itemCount === 1 ? "" : "s"}
                        </span>
                        <div className="max-w-[200px] truncate text-[11px] text-[var(--text-dim)]">
                          {row.productSummary}
                        </div>
                      </div>
                    </td>
                    <td className="tabular-nums">{fmtINR(row.orderValue, false)}</td>
                    <td>
                      {row.rider ? (
                        row.rider
                      ) : (
                        <span className="italic text-[var(--text-dim)]">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                    <td>
                      <PaymentBadge method={row.paymentMethod} status={row.paymentStatus} />
                    </td>
                    <td className="tabular-nums">{fmtDateTime(row.dispatchTime)}</td>
                    <td className="tabular-nums">{fmtDateTime(row.deliveryTime)}</td>
                    <td>
                      <SlaChip met={row.slaMet} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ----------------------------- pagination --------------------------- */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <nav aria-label="Orders pagination" className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              aria-label="Previous page"
              className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border text-[var(--text-mid)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)] disabled:cursor-not-allowed disabled:opacity-40"
              style={{ borderColor: "var(--line)" }}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            {pageItems(page, totalPages).map((p, i) =>
              p === "ellipsis" ? (
                <span key={`ellipsis-${i}`} aria-hidden="true" className="px-1 text-xs text-[var(--text-dim)]">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  aria-label={`Go to page ${p}`}
                  aria-current={p === page ? "page" : undefined}
                  className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-xs transition-colors ${
                    p === page
                      ? "font-semibold text-white"
                      : "text-[var(--text-mid)] hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)]"
                  }`}
                  style={
                    p === page
                      ? { background: "var(--accent)", borderColor: "var(--accent)" }
                      : { borderColor: "var(--line)" }
                  }
                >
                  {p}
                </button>
              ),
            )}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              aria-label="Next page"
              className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border text-[var(--text-mid)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)] disabled:cursor-not-allowed disabled:opacity-40"
              style={{ borderColor: "var(--line)" }}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </nav>
          <span className="text-[11px] text-[var(--text-dim)]">
            Page {data?.page ?? page} of {data?.totalPages ?? 1}
          </span>
        </div>
      </LmCard>
    </section>
  );
}

export default OrdersTab;
