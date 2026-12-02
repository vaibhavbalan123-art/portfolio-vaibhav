# Vaibhav Balan — Portfolio (Next.js 16)

Personal portfolio for Vaibhav Balan — Data / MIS / Logistics Operations
Analyst. Single-page site plus a standalone live dashboard route:

- 5 interactive live dashboards (Real-Time Sales, Enterprise BI Portal,
  Workforce Analytics, Fleet Operations, Logistics Delivery Performance)
- MIS Control Tower interactive build (flagship, browser-computed) with
  **six documented modules** — Overview, Hubs, Vendors, Billing & Payout,
  Trips & Man-Days, Data Quality (the six interactive tabs; delivery
  performance and exception alerts are covered inside Overview/Hubs and
  Data Quality — see `src/lib/site-facts.json` → `misControlTower.moduleMap`)
- Seven end-to-end builds in total — every headline figure on the site,
  in the PDFs and in this README traces back to `src/lib/site-facts.json`
- Last-Mile Operations Control Centre — `/dashboard/lastmile`, a live
  Next.js route with server-side KPI computation, dispatch board and CSV
  export over a simulated 10,000+ order dataset
- Skill-to-evidence mapping, code showcase (SQL / Python / DAX / Power Query / Excel)
- Case studies, data dictionaries, resume & portfolio PDF downloads
- Contact form with honest toast confirmation (SQLite store + optional
  email notification), dark/light themes, PWA manifest, sitemap

## Setup

```bash
# 1. install dependencies (bun recommended; npm/pnpm also work)
bun install

# 2. configure environment
cp .env.example .env        # set CONTACT_IP_SALT (required)
                            # optionally add RESEND_API_KEY + CONTACT_NOTIFY_EMAIL

# 3. push the database schema (SQLite, no server needed)
bun run db:generate
bun run db:push

# 4. start the dev server
bun run dev        # http://localhost:3000
```

## Production build

```bash
bun run build
bun run start      # serves the standalone build
```

## Automated QA

```bash
bun run typecheck      # tsc --noEmit (strict)
bun run lint           # eslint
bun run check          # consistency gate (modules, projects, domains,
                       # figures, duplicate ids, anchors, assets, PDF
                       # metadata/page counts, artifact freshness)
bun run check:routes   # route + API smoke tests against a running server
                       # (start `bun run dev` first; contact rate-limit
                       # tests need a freshly started server)
bun run build:pdfs     # regenerate every PDF from source
```

`scripts/check-consistency.mjs` fails the build on module-count drift
(the six documented Control-Tower modules), project-count drift (7
end-to-end builds), stale domains, outdated figures, broken glyphs,
duplicate HTML ids, unresolvable anchors, missing assets, wrong PDF
metadata/page counts and artifacts older than their generators.

## Structure

```
src/app/            routes & API handlers
  api/site          serves the portfolio HTML mirror at /
  api/resume|portfolio|dashboard/[id]   patched PDF streams
  api/contact       contact form endpoint
  api/lastmile/*    Last-Mile Control Centre APIs (summary, orders, dispatch,
                    riders, hubs, alerts, analytics, export, meta, simulate,
                    reset)
  dashboard/lastmile    live Last-Mile Operations Control Centre
  sitemap.ts        /sitemap.xml
public/
  index-mirror.html the portfolio page (single source of truth for content)
  assets/           compiled client chunks & fonts referenced by the mirror
  pdf/              resume, portfolio deck, 6 dashboard snapshot PDFs
                    (incl. dashboard-lastmile.pdf — Project 7 parity)
  screenshots/      dashboard card previews
  og-image.png      social preview image (home, shared with Next metadata)
  og-lastmile.png   social preview image (Last-Mile route)
  polish.css        visual refinement layer (loaded after build CSS)
  enhance.css       additive enhancement layer (loaded after polish.css)
prisma/             database schema
db/custom.db        SQLite database (safe to delete & re-push; git-ignored)
scripts/            PDF generators, patchers and QA tooling
```

## PDFs — generators and verification

Every PDF is regenerable from source; no hand-edited binaries:

```bash
python3 scripts/generate_resume.py           # resume.pdf (2 pages, ReportLab)
python3 scripts/generate_portfolio_deck.py   # portfolio.pdf (deck, ReportLab)
python3 scripts/generate_dashboard_lastmile.py  # dashboard-lastmile.pdf (Project 7)
python3 scripts/patch-pdf-branding.py        # dashboard PDF metadata (idempotent)
python3 scripts/patch-pdf-urls.py --verify   # assert the baked domain in all 8 PDFs
node scripts/generate-icons.mjs && python3 scripts/make_favicon.py  # icons + og images
```

Identity, domain and contact details load from the central facts file
`src/lib/site-facts.json` in every generator; the public domain also
lives in `src/lib/site-url.ts` (BAKED_DOMAIN) — the consistency gate
asserts all of them agree, so they cannot drift apart.

## Last-Mile demo state

The 10,000+ order dataset is generated deterministically in memory, keyed to
the current IST day: within the same simulated day, order IDs are identical
across server restarts (the live day's row count grows by a handful of rows
as the simulated day progresses — orders "not yet placed" do not exist).
Operator actions (rider assignment, status
changes) are persisted to SQLite (`LastmileOpsEvent`) **before** the
in-memory board is mutated, and stamped with a `datasetVersion` key they belong
to — events are replayed only while the same dataset window is active, and
older windows are retired instead of being replayed against shifted IDs.
`POST /api/lastmile/reset` wipes every persisted action and rebuilds the
pristine simulation.

## Notes

- The page content lives in `public/index-mirror.html`; `src/app/api/site`
  streams it at `/` with self-referencing URLs rewritten to the request host.
  Any visible-text change must be applied identically to the mirror AND every
  compiled chunk containing the string (see `scripts/rectify-phase1.mjs` for
  the guarded patch pattern).
- `polish.css` / `enhance.css` are presentation-only layers: no markup,
  content, data or logic changes.
- The theme toggle persists to `localStorage`; both dark (default) and light
  themes are fully supported.
