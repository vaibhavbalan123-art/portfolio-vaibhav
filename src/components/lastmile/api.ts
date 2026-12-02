"use client";

/**
 * Typed API client + TanStack Query hooks for the Last-Mile Control Centre.
 * All requests hit the /api/lastmile/* routes with the global filter context.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";
import type {
  AlertsPayload,
  AnalyticsPayload,
  DatasetMeta,
  DispatchBoard,
  HubMetrics,
  OrderDetail,
  OrderRow,
  OrdersPage,
  OrdersSort,
  RiderMetrics,
  SummaryKpis,
  ZoneMetrics,
} from "./api-types";
import { filtersToQuery, useFilters, type ApiFilters } from "./filter-store";
import { useToast } from "@/hooks/use-toast";

/**
 * Fetch JSON with an optional abort signal. Non-OK responses throw the
 * server-provided error message (F-3/F-18); malformed JSON throws a friendly
 * message instead of a raw SyntaxError (F-7).
 */
async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string } | null;
      if (body?.error) msg = body.error;
    } catch {
      /* keep default */
    }
    throw new Error(msg);
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new Error("Invalid response from server");
  }
}

/* ------------------------------- query keys ------------------------------- */

export const lmKeys = {
  meta: ["lm", "meta"] as const,
  summary: (f: ApiFilters) => ["lm", "summary", f] as const,
  orders: (f: ApiFilters, extra: Record<string, unknown>) =>
    ["lm", "orders", f, extra] as const,
  order: (id: string | null) => ["lm", "order", id] as const,
  riders: (f: ApiFilters) => ["lm", "riders", f] as const,
  hubs: (f: ApiFilters) => ["lm", "hubs", f] as const,
  analytics: (f: ApiFilters) => ["lm", "analytics", f] as const,
  alerts: (f: ApiFilters) => ["lm", "alerts", f] as const,
  dispatch: (f: ApiFilters) => ["lm", "dispatch", f] as const,
};

/* --------------------------------- hooks ---------------------------------- */

export function useMeta() {
  return useQuery({
    queryKey: lmKeys.meta,
    queryFn: ({ signal }) => getJson<DatasetMeta>("/api/lastmile/meta", signal),
    staleTime: 10 * 60_000,
  });
}

export function useSummary(f: ApiFilters) {
  // Data hooks wait for persisted-filter hydration so the first fetches
  // already honour restored filters (F-5); keepPreviousData prevents skeleton
  // flashes when the minute-ticking `to` rotates query keys (F-4).
  const hydrated = useFilters((s) => s.hydrated);
  return useQuery({
    queryKey: lmKeys.summary(f),
    queryFn: ({ signal }) =>
      getJson<SummaryKpis>(`/api/lastmile/summary?${filtersToQuery(f)}`, signal),
    enabled: hydrated,
    placeholderData: (prev) => prev,
  });
}

export interface OrdersQuery {
  page: number;
  pageSize: number;
  sort: OrdersSort;
  dir: "asc" | "desc";
  search: string;
}

export function useOrders(f: ApiFilters, q: OrdersQuery) {
  const hydrated = useFilters((s) => s.hydrated);
  const extra = { page: q.page, pageSize: q.pageSize, sort: q.sort, dir: q.dir, search: q.search || "" };
  return useQuery({
    queryKey: lmKeys.orders(f, extra),
    queryFn: ({ signal }) => {
      const p = new URLSearchParams(filtersToQuery(f));
      p.set("page", String(q.page));
      p.set("pageSize", String(q.pageSize));
      p.set("sort", q.sort);
      p.set("dir", q.dir);
      if (q.search) p.set("search", q.search);
      return getJson<OrdersPage>(`/api/lastmile/orders?${p.toString()}`, signal);
    },
    enabled: hydrated,
    placeholderData: (prev) => prev,
  });
}

export function useOrderDetail(id: string | null) {
  return useQuery({
    queryKey: lmKeys.order(id),
    queryFn: ({ signal }) =>
      getJson<OrderDetail>(`/api/lastmile/orders/${encodeURIComponent(id!)}`, signal),
    enabled: !!id,
  });
}

export function useRiders(f: ApiFilters, options?: Partial<UseQueryOptions<{ riders: RiderMetrics[] }>>) {
  const hydrated = useFilters((s) => s.hydrated);
  return useQuery({
    queryKey: lmKeys.riders(f),
    queryFn: ({ signal }) =>
      getJson<{ riders: RiderMetrics[] }>(`/api/lastmile/riders?${filtersToQuery(f)}`, signal),
    enabled: hydrated,
    placeholderData: (prev) => prev,
    ...options,
  });
}

export function useHubs(f: ApiFilters) {
  const hydrated = useFilters((s) => s.hydrated);
  return useQuery({
    queryKey: lmKeys.hubs(f),
    queryFn: ({ signal }) =>
      getJson<{ hubs: HubMetrics[]; zones: ZoneMetrics[] }>(
        `/api/lastmile/hubs?${filtersToQuery(f)}`,
        signal
      ),
    enabled: hydrated,
    placeholderData: (prev) => prev,
  });
}

export function useAnalytics(f: ApiFilters) {
  const hydrated = useFilters((s) => s.hydrated);
  return useQuery({
    queryKey: lmKeys.analytics(f),
    queryFn: ({ signal }) =>
      getJson<AnalyticsPayload>(`/api/lastmile/analytics?${filtersToQuery(f)}`, signal),
    enabled: hydrated,
    placeholderData: (prev) => prev,
  });
}

export function useAlerts(f: ApiFilters) {
  const hydrated = useFilters((s) => s.hydrated);
  return useQuery({
    queryKey: lmKeys.alerts(f),
    queryFn: ({ signal }) => getJson<AlertsPayload>(`/api/lastmile/alerts?${filtersToQuery(f)}`, signal),
    enabled: hydrated,
    placeholderData: (prev) => prev,
  });
}

export function useDispatchBoard(f: ApiFilters) {
  const hydrated = useFilters((s) => s.hydrated);
  return useQuery({
    queryKey: lmKeys.dispatch(f),
    queryFn: ({ signal }) => getJson<DispatchBoard>(`/api/lastmile/dispatch?${filtersToQuery(f)}`, signal),
    enabled: hydrated,
    placeholderData: (prev) => prev,
    refetchInterval: 60_000, // ops board refreshes like a live console
  });
}

/**
 * Live demo control — injects fresh "just placed" orders into the simulated
 * day so the dispatch board always has a working queue. Injected orders are
 * in-memory only (they vanish on the next dataset rebuild) — the toast says so.
 */
export function useSimulateOrders() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (count: number) => {
      const res = await fetch("/api/lastmile/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count }),
      });
      if (!res.ok) {
        let msg = `Simulation failed (${res.status})`;
        try {
          const body = await res.json();
          if (body?.error) msg = body.error;
        } catch {
          /* keep default */
        }
        throw new Error(msg);
      }
      return (await res.json()) as { ok: boolean; created: number };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["lm"] });
      toast({
        title: `Simulated ${data.created} new order${data.created === 1 ? "" : "s"}`,
        description:
          "Injected into the live simulated day — they are demo artifacts and clear on the next dataset rebuild.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Simulation failed",
        description: err.message || "Please try again in a moment.",
        variant: "destructive",
      });
    },
  });
}

/* -------------------------------- mutations ------------------------------- */

interface MutationResult {
  ok: boolean;
  error?: string;
  order?: OrderDetail;
}

function useOpsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      action: "assign" | "status";
      orderId: string;
      riderId?: string;
      status?: string;
      reason?: string;
    }) => {
      const res = await fetch("/api/lastmile/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      // Surface HTTP failures as real errors (F-3): 400/404/429 must not be
      // treated as success or trigger the cache-wide invalidation below.
      if (!res.ok) {
        let msg = `Request failed (HTTP ${res.status})`;
        try {
          const body = (await res.json()) as { error?: string } | null;
          if (body?.error) msg = body.error;
        } catch {
          /* keep default */
        }
        throw new Error(msg);
      }
      return (await res.json()) as MutationResult;
    },
    onSuccess: () => {
      // ops changes ripple across every view (success only — see above)
      qc.invalidateQueries({ queryKey: ["lm"] });
    },
  });
}

export function useAssignRider() {
  const mut = useOpsMutation();
  return {
    ...mut,
    mutate: (orderId: string, riderId: string) =>
      mut.mutate({ action: "assign", orderId, riderId }),
  };
}

export function useChangeStatus() {
  const mut = useOpsMutation();
  return {
    ...mut,
    mutate: (orderId: string, status: string, reason?: string) =>
      mut.mutate({ action: "status", orderId, status, reason }),
  };
}

/**
 * Demo reset — clears every persisted operator action and rebuilds the
 * pristine simulated dataset. Invalidates all Control Centre queries so
 * every open tab refetches the restored state. Toasts on both outcomes so
 * the button always gives visible feedback.
 */
export function useResetDemo() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/lastmile/reset", { method: "POST" });
      if (!res.ok) {
        let msg = `Reset failed (${res.status})`;
        try {
          const body = await res.json();
          if (body?.error) msg = body.error;
        } catch {
          /* keep default */
        }
        throw new Error(msg);
      }
      return (await res.json()) as {
        ok: boolean;
        deletedEvents: number;
        scope: "session" | "all";
      };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["lm"] });
      toast({
        title: "Demo reset",
        description:
          data.scope === "all"
            ? `Cleared all ${data.deletedEvents} visitor action${
                data.deletedEvents === 1 ? "" : "s"
              }. The pristine simulated dataset is restored.`
            : `Cleared ${data.deletedEvents} of your visitor action${
                data.deletedEvents === 1 ? "" : "s"
              }. Other visitors' actions stay on the shared board.`,
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Reset failed",
        description: err.message || "Please try again in a moment.",
        variant: "destructive",
      });
    },
  });
}

/** Client-side CSV download honouring the active filters. */
export async function downloadOrdersCsv(f: ApiFilters): Promise<void> {
  const res = await fetch(`/api/lastmile/export?${filtersToQuery(f)}`);
  if (!res.ok) {
    // Surface the server's error detail when it provides one (F-18).
    let msg = `Export failed (HTTP ${res.status})`;
    try {
      const body = (await res.json()) as { error?: string } | null;
      if (body?.error) msg = body.error;
    } catch {
      /* keep default */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lastmile-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export type { OrderRow };
