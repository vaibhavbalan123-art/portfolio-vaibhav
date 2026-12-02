"use client";

/**
 * Last-Mile Operations Control Centre — application shell.
 * Sticky header, global filter bar, tab navigation, demo-data disclaimer
 * and footer. Tab bodies live in ./tabs/*.
 */

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ClipboardList,
  Moon,
  Radar,
  RotateCcw,
  Sun,
  Users,
  Warehouse,
  LayoutDashboard,
  Siren,
  LineChart,
  ShieldAlert,
  Zap,
} from "lucide-react";
import { useFilters } from "./filter-store";
import { FilterBar } from "./FilterBar";
import { useResetDemo } from "./api";
import { DEMO_DISCLAIMER } from "@/lib/lastmile/types";
import { OverviewTab } from "./tabs/OverviewTab";
import { OrdersTab } from "./tabs/OrdersTab";
import { DispatchTab } from "./tabs/DispatchTab";
import { HubsTab } from "./tabs/HubsTab";
import { RidersTab } from "./tabs/RidersTab";
import { AlertsTab } from "./tabs/AlertsTab";
import { AnalyticsTab } from "./tabs/AnalyticsTab";
import { OrderDetailDialog } from "./tabs/OrderDetailDialog";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "dispatch", label: "Dispatch", icon: Radar },
  { id: "hubs", label: "Hubs & Zones", icon: Warehouse },
  { id: "riders", label: "Riders", icon: Users },
  { id: "alerts", label: "SLA Alerts", icon: Siren },
  { id: "analytics", label: "Analytics", icon: LineChart },
] as const;

type TabId = (typeof TABS)[number]["id"];

function DisclaimerBanner() {
  return (
    <div
      className="border-b px-4 py-2 sm:px-6"
      style={{ background: "#f59e0b0d", borderColor: "#f59e0b33" }}
      role="note"
      aria-label="Demonstration data notice"
    >
      <div className="container mx-auto flex max-w-7xl items-center justify-center gap-2 text-center">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
        <p className="text-[11px] font-medium leading-snug text-amber-300/90 sm:text-xs">
          {DEMO_DISCLAIMER}
        </p>
      </div>
    </div>
  );
}

function ThemeToggle() {
  const theme = useFilters((s) => s.theme);
  const toggleTheme = useFilters((s) => s.toggleTheme);
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="rounded-md p-2 text-[var(--text-soft)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)]"
    >
      {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

/**
 * Two-step demo reset — first click arms the button ("Confirm reset"),
 * a second click within 4 s wipes all visitor mutations and rebuilds the
 * pristine simulated dataset. Keeps the public demo honest without a
 * blocking window.confirm.
 */
function ResetDemoButton() {
  const [confirming, setConfirming] = React.useState(false);
  const reset = useResetDemo();
  const armTimer = React.useRef<number | null>(null);

  React.useEffect(
    () => () => {
      if (armTimer.current) window.clearTimeout(armTimer.current);
    },
    []
  );

  const onClick = () => {
    if (reset.isPending) return;
    if (!confirming) {
      setConfirming(true);
      armTimer.current = window.setTimeout(() => setConfirming(false), 4000);
      return;
    }
    if (armTimer.current) window.clearTimeout(armTimer.current);
    setConfirming(false);
    reset.mutate();
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={reset.isPending}
      aria-label="Reset the simulated demo dataset to its pristine state"
      title="Reset demo: clears visitor actions and restores the pristine simulation"
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-60 ${
        confirming
          ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
          : "border-[var(--line)] text-[var(--text-soft)] hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)]"
      }`}
    >
      <RotateCcw
        className={`h-3.5 w-3.5 ${reset.isPending ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      <span className="hidden lg:inline">
        {reset.isPending ? "Resetting\u2026" : confirming ? "Confirm reset" : "Reset demo"}
      </span>
    </button>
  );
}

/**
 * "Use this demo in 60 seconds" — a three-step quick-start shown above the
 * tabs on first visit (dismissal persisted in localStorage). Every step
 * maps to a real control in the demo; nothing here is decorative.
 */
function QuickStartGuide({ onGo }: { onGo: (t: TabId) => void }) {
  const [open, setOpen] = React.useState(false);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    setReady(true);
    setOpen(window.localStorage.getItem("lm-quickstart-dismissed") !== "1");
  }, []);

  const dismiss = () => {
    setOpen(false);
    window.localStorage.setItem("lm-quickstart-dismissed", "1");
  };

  if (!ready || !open) return null;

  return (
    <section
      aria-label="Use this demo in 60 seconds"
      className="container mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6"
    >
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
            <Zap className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Use this demo in 60 seconds
          </h2>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss the quick-start guide"
            title="Dismiss"
            className="rounded-md border border-[var(--line)] px-2 py-1 text-[11px] font-medium text-[var(--text-dim)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)]"
          >
            Got it
          </button>
        </div>
        <ol className="mt-3 grid gap-2 text-[13px] leading-relaxed text-[var(--text-soft)] sm:grid-cols-3">
          <li className="rounded-lg bg-[var(--surface-soft)] p-3">
            <span className="font-semibold text-[var(--text-strong)]">1.</span>{" "}
            Open the{" "}
            <button
              type="button"
              onClick={() => onGo("dispatch")}
              className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
            >
              Dispatch tab
            </button>{" "}
            and press <em>Simulate new orders</em> — a live cohort enters the pipeline.
          </li>
          <li className="rounded-lg bg-[var(--surface-soft)] p-3">
            <span className="font-semibold text-[var(--text-strong)]">2.</span>{" "}
            Assign a rider to a Ready-for-Dispatch order, then advance it: Rider
            Assigned &rarr; Out for Delivery &rarr; Delivered.
          </li>
          <li className="rounded-lg bg-[var(--surface-soft)] p-3">
            <span className="font-semibold text-[var(--text-strong)]">3.</span>{" "}
            Watch the KPI strip and SLA alerts react; filter to one hub and hit{" "}
            <em>Export CSV</em>. <em>Reset demo</em> restores the pristine day.
          </li>
        </ol>
        <p className="mt-2 flex items-center gap-1 text-[11px] text-[var(--text-dim)]">
          <ChevronDown className="h-3 w-3" aria-hidden="true" />
          Everything is simulated demo data — your actions persist for this simulated day and can
          always be rolled back with Reset demo.
        </p>
      </div>
    </section>
  );
}

function Shell() {
  const theme = useFilters((s) => s.theme);
  const setTheme = useFilters((s) => s.setTheme);
  const hydrateFilters = useFilters((s) => s.hydrate);
  const [tab, setTab] = React.useState<TabId>("overview");
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const headerRef = React.useRef<HTMLElement | null>(null);
  const tabRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  // Order detail dialog is owned by the shell so both the Orders table and
  // the SLA Alerts order-id chips can open it (F-11).
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(null);
  const openOrder = React.useCallback((id: string) => setSelectedOrderId(id), []);
  const closeOrder = React.useCallback(() => setSelectedOrderId(null), []);

  // restore theme preference
  React.useEffect(() => {
    const saved = window.localStorage.getItem("lm-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, [setTheme]);

  // restore persisted filters before the first data fetches — the data hooks
  // are gated on the store's `hydrated` flag, which flips in this effect (F-5)
  React.useEffect(() => {
    hydrateFilters();
  }, [hydrateFilters]);

  // publish the theme on <html> so Radix portals (dialog / popover / tooltip)
  // rendered outside .lm-root still resolve the active design tokens; the
  // cleanup restores whatever class state <html> had before we mounted (F-12)
  React.useEffect(() => {
    const root = document.documentElement;
    const prev = root.classList.contains("lm-light");
    root.classList.toggle("lm-light", theme === "light");
    return () => {
      root.classList.toggle("lm-light", prev);
    };
  }, [theme]);

  // measure the sticky header (title row + tabs) and publish it as a CSS
  // variable so the filter bar sticks exactly below it and stays fully
  // clickable (F-1). ResizeObserver covers text wrap and zoom changes.
  React.useEffect(() => {
    const root = rootRef.current;
    const header = headerRef.current;
    if (!root || !header) return;
    const setVar = () => {
      root.style.setProperty("--lm-header-h", `${header.offsetHeight}px`);
    };
    setVar();
    const ro = new ResizeObserver(setVar);
    ro.observe(header);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--lm-header-h");
    };
  }, []);

  const onTab = (t: TabId) => {
    setTab(t);
    const el = document.getElementById("lm-main");
    if (el && window.scrollY > 120) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // ARIA tabs keyboard pattern (F-10): roving tabindex + Arrow/Home/End keys
  // move focus AND activate the tab.
  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const last = TABS.length - 1;
    let next: number;
    switch (e.key) {
      case "ArrowRight":
        next = idx === last ? 0 : idx + 1;
        break;
      case "ArrowLeft":
        next = idx === 0 ? last : idx - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    e.preventDefault();
    onTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <div
      ref={rootRef}
      className={`lm-root flex min-h-screen flex-col ${theme === "light" ? "lm-light" : ""}`}
    >
      <a
        href="#lm-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-[var(--accent)] focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to dashboard
      </a>

      {/* ------------------------------- header ------------------------------- */}
      <header ref={headerRef} className="lm-header sticky top-0 z-40">
        <div className="container mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href="/"
              className="flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-xs font-medium text-[var(--text-soft)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text-strong)]"
              title="Back to portfolio"
              aria-label="Back to portfolio home"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Portfolio</span>
            </a>
            <span className="hidden h-6 w-px bg-[var(--line)] sm:block" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                style={{ background: "linear-gradient(135deg,#ef4444,#f97316)" }}
                aria-hidden="true"
              >
                P7
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-semibold text-[var(--text-strong)]">
                  Last-Mile Ops Control Centre
                </p>
                <p className="hidden text-[10px] text-[var(--text-dim)] sm:block">
                  Retail E-commerce &amp; Last-Mile Operations · Project 7
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="mr-1 hidden items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 md:inline-flex">
              <span className="live-pulse-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              Live simulation
            </span>
            <ResetDemoButton />
            <ThemeToggle />
          </div>
        </div>

        {/* tabs */}
        <nav aria-label="Dashboard sections" className="border-t" style={{ borderColor: "var(--line)" }}>
          <div className="lm-scroll container mx-auto flex max-w-7xl items-center gap-0.5 overflow-x-auto px-4 sm:px-6" role="tablist" aria-orientation="horizontal">
            {TABS.map((t, i) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  id={`tab-${t.id}`}
                  aria-controls={active ? `panel-${t.id}` : undefined}
                  tabIndex={active ? 0 : -1}
                  onClick={() => onTab(t.id)}
                  onKeyDown={(e) => onTabKeyDown(e, i)}
                  className={`lm-nav-btn inline-flex items-center gap-1.5 ${active ? "is-active" : ""}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <DisclaimerBanner />
      <FilterBar />
      <QuickStartGuide onGo={onTab} />

      {/* -------------------------------- main -------------------------------- */}
      <main id="lm-main" tabIndex={-1} className="container mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "overview" ? <OverviewTab /> : null}
          {tab === "orders" ? <OrdersTab onOpenOrder={openOrder} /> : null}
          {tab === "dispatch" ? <DispatchTab /> : null}
          {tab === "hubs" ? <HubsTab /> : null}
          {tab === "riders" ? <RidersTab /> : null}
          {tab === "alerts" ? <AlertsTab onOpenOrder={openOrder} /> : null}
          {tab === "analytics" ? <AnalyticsTab /> : null}
        </div>
      </main>

      {/* ------------------------------- footer ------------------------------- */}
      <footer className="mt-auto border-t" style={{ borderColor: "var(--line)", background: "var(--surface-dim)" }}>
        <div className="container mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-center sm:flex-row sm:px-6 sm:text-left">
          <p className="text-[11px] leading-snug text-[var(--text-dim)]">
            <Activity className="mr-1 inline h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
            {DEMO_DISCLAIMER}
          </p>
          <p className="text-[11px] text-[var(--text-dim6)]">
            Project 7 · Retail E-commerce &amp; Last-Mile Operations Control Centre · Next.js + recharts · Simulated dataset
          </p>
        </div>
      </footer>

      {/* order detail dialog shared by Orders rows and Alerts order-id chips (F-11) */}
      <OrderDetailDialog orderId={selectedOrderId} onClose={closeOrder} />
    </div>
  );
}

export function LastmileApp() {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
            staleTime: 30_000,
          },
        },
      })
  );
  return (
    <QueryClientProvider client={client}>
      <Shell />
    </QueryClientProvider>
  );
}
