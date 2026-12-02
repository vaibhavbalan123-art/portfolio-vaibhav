"use client";

/**
 * Global filter + theme state for the Last-Mile Operations Control Centre.
 * Every tab, chart and table reads from this store so all views react to
 * the same filter context.
 */

import { create } from "zustand";
import { STATUS_LABELS, type OrderStatus } from "@/lib/lastmile/types";

export type Preset = "24h" | "7d" | "14d" | "30d" | "custom";

export const PRESETS: { id: Exclude<Preset, "custom">; label: string; hours: number }[] = [
  { id: "24h", label: "Last 24h", hours: 24 },
  { id: "7d", label: "Last 7 days", hours: 24 * 7 },
  { id: "14d", label: "Last 14 days", hours: 24 * 14 },
  { id: "30d", label: "Last 30 days", hours: 24 * 30 },
];

export interface FilterState {
  preset: Preset;
  customFrom: number | null;
  customTo: number | null;
  hubs: string[];
  zones: string[];
  statuses: OrderStatus[];
  theme: "dark" | "light";
  /** True once persisted filters (sessionStorage) have been restored. */
  hydrated: boolean;

  setPreset: (p: Exclude<Preset, "custom">) => void;
  setCustomRange: (from: number, to: number) => void;
  toggleHub: (id: string) => void;
  setHubs: (ids: string[]) => void;
  toggleZone: (id: string) => void;
  setZones: (ids: string[]) => void;
  toggleStatus: (s: OrderStatus) => void;
  setStatuses: (s: OrderStatus[]) => void;
  reset: () => void;
  setTheme: (t: "dark" | "light") => void;
  toggleTheme: () => void;
  /** Restore persisted filters; must run before the first data fetches. */
  hydrate: () => void;
}

const DAY = 86_400_000;

/* ------------------------ persisted filter state (F-5) --------------------- */

const FILTERS_STORAGE_KEY = "lm-filters-v1";
const VALID_PRESETS = new Set<string>(["24h", "7d", "14d", "30d", "custom"]);
const VALID_STATUSES = new Set<string>(Object.keys(STATUS_LABELS));

interface PersistedFilters {
  preset: Preset;
  customFrom: number | null;
  customTo: number | null;
  hubs: string[];
  zones: string[];
  statuses: OrderStatus[];
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

/** Read + shape-validate the persisted filters; corrupt entries are ignored. */
function readPersistedFilters(): Partial<PersistedFilters> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(FILTERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const p = parsed as Record<string, unknown>;
    const out: Partial<PersistedFilters> = {};
    if (typeof p.preset === "string" && VALID_PRESETS.has(p.preset)) {
      out.preset = p.preset as Preset;
    }
    if (typeof p.customFrom === "number" && Number.isFinite(p.customFrom)) {
      out.customFrom = p.customFrom;
    }
    if (typeof p.customTo === "number" && Number.isFinite(p.customTo)) {
      out.customTo = p.customTo;
    }
    if (isStringArray(p.hubs)) out.hubs = p.hubs;
    if (isStringArray(p.zones)) out.zones = p.zones;
    if (isStringArray(p.statuses)) {
      out.statuses = p.statuses.filter((s): s is OrderStatus => VALID_STATUSES.has(s));
    }
    return out;
  } catch {
    return null; // corrupt / unavailable storage — fall back to defaults
  }
}

function persistFilters(s: FilterState): void {
  if (typeof window === "undefined") return;
  try {
    const payload: PersistedFilters = {
      preset: s.preset,
      customFrom: s.customFrom,
      customTo: s.customTo,
      hubs: s.hubs,
      zones: s.zones,
      statuses: s.statuses,
    };
    window.sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* storage unavailable (private mode / quota) — filters simply won't persist */
  }
}

export const useFilters = create<FilterState>((set) => ({
  preset: "7d",
  customFrom: null,
  customTo: null,
  hubs: [],
  zones: [],
  statuses: [],
  theme: "dark",
  hydrated: false,

  setPreset: (p) => set({ preset: p }),
  setCustomRange: (from, to) => set({ preset: "custom", customFrom: from, customTo: to }),
  toggleHub: (id) =>
    set((s) => ({
      hubs: s.hubs.includes(id) ? s.hubs.filter((h) => h !== id) : [...s.hubs, id],
    })),
  setHubs: (ids) => set({ hubs: ids }),
  toggleZone: (id) =>
    set((s) => ({
      zones: s.zones.includes(id) ? s.zones.filter((z) => z !== id) : [...s.zones, id],
    })),
  setZones: (ids) => set({ zones: ids }),
  toggleStatus: (st) =>
    set((s) => ({
      statuses: s.statuses.includes(st)
        ? s.statuses.filter((x) => x !== st)
        : [...s.statuses, st],
    })),
  setStatuses: (sts) => set({ statuses: sts }),
  reset: () => set({ preset: "7d", customFrom: null, customTo: null, hubs: [], zones: [], statuses: [] }),
  setTheme: (theme) => set({ theme }),
  toggleTheme: () =>
    set((s) => {
      const theme = s.theme === "dark" ? "light" : "dark";
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lm-theme", theme);
      }
      return { theme };
    }),
  hydrate: () => set({ ...(readPersistedFilters() ?? {}), hydrated: true }),
}));

// Persist every filter change (direct write — sessionStorage is cheap and
// synchronous; theme is persisted separately via "lm-theme").
if (typeof window !== "undefined") {
  useFilters.subscribe((s, prev) => {
    if (
      s.preset === prev.preset &&
      s.customFrom === prev.customFrom &&
      s.customTo === prev.customTo &&
      s.hubs === prev.hubs &&
      s.zones === prev.zones &&
      s.statuses === prev.statuses
    ) {
      return; // unrelated change (theme, hydration flag) — nothing to save
    }
    persistFilters(s);
  });
}

/** Resolved date window (epoch ms) derived from the preset. */
const WINDOW_TICK_MS = 60_000; // stabilise query keys for 60s at a time

export function useDateWindow(): { from: number; to: number } {
  const preset = useFilters((s) => s.preset);
  const customFrom = useFilters((s) => s.customFrom);
  const customTo = useFilters((s) => s.customTo);
  if (preset === "custom" && customFrom != null && customTo != null) {
    return { from: customFrom, to: customTo + DAY - 1 };
  }
  const hours = PRESETS.find((p) => p.id === preset)?.hours ?? 168;
  // snap "now" to the current minute so query keys stay stable between renders
  const to = Math.floor(Date.now() / WINDOW_TICK_MS) * WINDOW_TICK_MS;
  return { from: to - hours * 3_600_000, to };
}

/** Serializable filter payload used for API query strings and query keys. */
export interface ApiFilters {
  from: number;
  to: number;
  hubs: string[];
  zones: string[];
  statuses: OrderStatus[];
  /** Optional free-text search (order id / customer) — used by CSV export. */
  search?: string;
}

export type PartialApiFilters = Partial<ApiFilters>;

/** Full reactive filter snapshot — use inside components. */
export function useApiFilters(): ApiFilters {
  const hubs = useFilters((s) => s.hubs);
  const zones = useFilters((s) => s.zones);
  const statuses = useFilters((s) => s.statuses);
  const { from, to } = useDateWindow();
  return { from, to, hubs, zones, statuses };
}

export function filtersToQuery(f: PartialApiFilters): string {
  const p = new URLSearchParams();
  if (f.from != null) p.set("from", String(f.from));
  if (f.to != null) p.set("to", String(f.to));
  if (f.hubs?.length) p.set("hubs", f.hubs.join(","));
  if (f.zones?.length) p.set("zones", f.zones.join(","));
  if (f.statuses?.length) p.set("statuses", f.statuses.join(","));
  if (f.search) p.set("search", f.search);
  return p.toString();
}
