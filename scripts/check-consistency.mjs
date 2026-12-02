/**
 * Consistency gate — fails the build when any known-stale string reappears
 * anywhere in the repo (site surfaces, source, scripts, README) or in the
 * text layer of any shipped PDF, when canonical figures go missing from the
 * surfaces that must carry them, when counts (modules / projects) disagree
 * between the central facts file and any surface, when the mirror carries
 * duplicate HTML ids, broken anchors, missing assets or invalid links, when
 * PDF metadata is wrong, or when generated artifacts are older than the
 * scripts that produce them.
 *
 * Run: node scripts/check-consistency.mjs
 */
import { readFileSync, readdirSync, existsSync, statSync } from "fs";
import { execFileSync } from "child_process";

let failures = 0;
const fail = (msg) => {
  console.error(`FAIL ${msg}`);
  failures++;
};
const ok = (msg) => console.log(`ok   ${msg}`);

// Honest section summaries: a section's closing "ok" line is only printed
// when NOTHING failed inside that section. Otherwise a neutral marker is
// emitted instead of a success claim that would contradict the FAIL lines
// above it (the exit code was already correct; the log lied).
let sectionMark = 0;
const beginSection = () => {
  sectionMark = failures;
};
const endSection = (msg) => {
  if (failures === sectionMark) ok(msg);
  else console.error(`--   ${msg} [SKIPPED: ${failures - sectionMark} check(s) failed above]`);
};

/** Probe for an external tool (pdftotext/pdfinfo) without crashing. */
const toolMissing = (cmd) => {
  try {
    execFileSync("sh", ["-c", `command -v ${cmd} >/dev/null 2>&1`], { stdio: "pipe" });
    return false;
  } catch {
    return true;
  }
};

/* ---------------- 0. central facts file ---------------- */

const FACTS = JSON.parse(readFileSync("src/lib/site-facts.json", "utf-8"));
const DOMAIN = FACTS.site.domain; // z190eau9y8h1-d.space-z.ai
const SITE_URL = FACTS.site.url; // https://z190eau9y8h1-d.space-z.ai
const EMAIL = FACTS.site.email; // vaibhavbalan137@gmail.com
const MODULES_EXPECTED = [
  "Overview",
  "Hubs",
  "Vendors",
  "Billing & Payout",
  "Trips & Man-Days",
  "Data Quality",
];
const PROJECT_SLUGS_EXPECTED = [
  "control-tower",
  "logistics",
  "fleet",
  "bi",
  "workforce",
  "sales",
  "lastmile",
];

if (FACTS.builds.misControlTowerModules !== 6) {
  fail(`site-facts.json builds.misControlTowerModules must be 6, found ${FACTS.builds.misControlTowerModules}`);
}
if (FACTS.builds.endToEnd !== 7) {
  fail(`site-facts.json builds.endToEnd must be 7, found ${FACTS.builds.endToEnd}`);
}
if (JSON.stringify(FACTS.misControlTower.modules) !== JSON.stringify(MODULES_EXPECTED)) {
  fail(`site-facts.json misControlTower.modules mismatch: ${JSON.stringify(FACTS.misControlTower.modules)}`);
}
ok("site-facts.json: 6 modules, 7 end-to-end builds, module list canonical");

/* ---------------- 1. stale strings must not exist ---------------- */

beginSection();

const STALE = [
  "1,628 delayed",
  "computed in the browser over",
  "AED 120K",
  "Carrefour",
  "Talabat",
  "E Food",
  "Sharjah Co-op",
  "Americana",
  "TAWSEEL",
  "Aramex",
  "Fetchr",
  "Naqel",
  "Wimo",
  "q1eq691kx7c1",
  // retired public host (migrated to FACTS.site.domain on 23-11-2026)
  "u1mxf9fct661",
  // retired fleet KPIs: 87.3% was not derivable from its own parts
  // (asset-weighted = (395*91+140*83+36*78)/571 = 88.2%); 13.0% summed with
  // it to 100.3 — replaced by 88.2% utilization + 11.8% complement downtime.
  // The last two needles also guard the LIVE dashboard's scenario formula
  // (chunk 8735963 computes kpis from these constants).
  "87.3%",
  "13.0%",
  "[n]:87.3",
  "[n]:13)*(",
  // simulated workforce dataset must never read as client work
  "per client project",
  "nine client projects",
  // canonical wording is "five interactive dashboards"
  "five live dashboards",
  // sales unit consistency: the dataset is 52,847 orders, not transactions
  "Transactions processed (demo dataset)",
  // institution naming unified with recruiter/experience/JSON-LD surfaces
  "(SRM University, 2020",
  "7 × 3",
  "Six end-to-end",
  "five end-to-end",
  "Six live interactive surfaces",
  "Data Analyst | BI Developer | Logistics Analytics",
  "/exports/",
  // retired 8-module chip labels (consolidated into the six documented modules)
  "Executive Overview",
  "Trip/Man-Day Monitoring",
  // conflicting module counts in prose
  "Eight modules",
  "eight modules",
  "Eight-module",
  "eight-module",
  "8 modules",
  // retired OG image (replaced by og-image.png everywhere)
  '"/og.png"',
];

// Glyph-level defects (broken currency symbols, double-encoded UTF-8,
// full-width punctuation in Latin UI text) are only meaningful on
// user-visible surfaces. Framework-internal chunks legitimately contain
// "«nxt-icon»" namespace markers and codec fallback constants, so the glyph
// checks skip them.
const STALE_GLYPHS = ["»", "\uFFFD", "â€", "Â", "\uFF09", "\uFF08", "\uFF05", "\uFF0C", "\uFF1A", "\uFF1B", "\uFF1F"];
// site-facts.json documents the 8-label -> 6-module consolidation in
// misControlTower.moduleMap; its keys are documentation, not rendered text.
const STALE_SKIP_FILES = new Set(["src/lib/site-facts.json"]);

// Every text surface that must stay clean: the mirror, ALL compiled chunks,
// manifest, robots, README, scripts and src.
const SCAN_FILES = new Set([
  "public/index-mirror.html",
  "README.md",
  "scripts/generate_resume.py",
  "scripts/generate_portfolio_deck.py",
  "scripts/generate_dashboard_lastmile.py",
  "scripts/patch-pdf-urls.py",
  "scripts/generate-icons.mjs",
  "src/app/layout.tsx",
  "src/app/dashboard/lastmile/page.tsx",
  "src/lib/lastmile/types.ts",
  "src/lib/site-url.ts",
  "src/lib/site-facts.json",
  "public/manifest.webmanifest",
  "public/robots.txt",
]);
for (const f of readdirSync("public/assets/static/chunks")) {
  if (f.endsWith(".js")) SCAN_FILES.add(`public/assets/static/chunks/${f}`);
}

// Content chunks carry visible text; framework chunks are minified runtime
// libraries and only get the core stale scan.
const CONTENT_CHUNKS = new Set([
  "public/assets/static/chunks/d73cd46463ddf5c7.js",
  "public/assets/static/chunks/8735963ec1b9bd47.js",
  "public/assets/static/chunks/6fb74e4e5749fca4.js",
]);

for (const f of SCAN_FILES) {
  if (!existsSync(f)) {
    fail(`missing file: ${f}`);
    continue;
  }
  const text = readFileSync(f, "utf-8");
  const isFrameworkChunk =
    f.startsWith("public/assets/static/chunks/") && !CONTENT_CHUNKS.has(f);
  for (const s of STALE) {
    if (STALE_SKIP_FILES.has(f)) continue;
    // "computed in the browser" is TRUE for the MIS Control Tower — only the
    // specific "computed in the browser over" phrasing (Last-Mile claim) is stale.
    if (text.includes(s)) fail(`${f} contains stale string: ${JSON.stringify(s)}`);
  }
  if (!isFrameworkChunk && !STALE_SKIP_FILES.has(f)) {
    // user-visible surfaces: broken glyphs must never appear. Framework
    // chunks legitimately contain "«nxt-icon»" markers / codec fallbacks.
    for (const s of STALE_GLYPHS) {
      if (text.includes(s)) fail(`${f} contains broken glyph: ${JSON.stringify(s)}`);
    }
  }
}
for (const f of CONTENT_CHUNKS) {
  if (!existsSync(f)) {
    fail(`missing content chunk: ${f}`);
    continue;
  }
  const text = readFileSync(f, "utf-8");
  for (const s of STALE_GLYPHS) {
    if (text.includes(s)) fail(`${f} contains broken glyph: ${JSON.stringify(s)}`);
  }
}
endSection(`stale-string scan over mirror, ${readdirSync("public/assets/static/chunks").filter((f) => f.endsWith(".js")).length} chunks, source, scripts, README`);

/* ---------------- 2. PDF text layers ---------------- */

beginSection();
const pdfToolsReady = !toolMissing("pdftotext") && !toolMissing("pdfinfo");
if (!pdfToolsReady) {
  fail("pdftotext/pdfinfo (poppler-utils) not found — PDF verification cannot run. Install poppler-utils and re-run.");
}

const PDFS = [
  "resume",
  "portfolio",
  "dashboard-bi",
  "dashboard-fleet",
  "dashboard-logistics",
  "dashboard-sales",
  "dashboard-workforce",
  "dashboard-lastmile",
];

for (const p of PDFS) {
  const path = `public/pdf/${p}.pdf`;
  if (!existsSync(path)) {
    fail(`missing PDF: ${path}`);
    continue;
  }
  if (!pdfToolsReady) continue;
  const text = execFileSync("pdftotext", [path, "-"], { encoding: "utf-8" });
  for (const s of ["q1eq691kx7c1", "AED 120K", "»", "1,628 delayed", "Carrefour", "TAWSEEL", "\uFFFD", "87.3%", "13.0%", "nine client projects", "client projects"]) {
    if (text.includes(s)) fail(`${path} text layer contains: ${s}`);
  }
  // every PDF must carry the current canonical domain (never a stale one)
  if (!text.includes(DOMAIN)) fail(`${path} text layer missing canonical domain ${DOMAIN}`);
}
endSection(`PDF text layers scanned (${PDFS.length} PDFs, stale-free, canonical domain ${DOMAIN})`);

// per-PDF canonical figures — every printed headline number must be present
// and must equal the facts value (regeneration drift guard)
beginSection();
const fmt = (n) => n.toLocaleString("en-US");
const PDF_NEEDLES = {
  resume: [
    "88.2% overall",
    "11.8% downtime",
    "88.2% asset-weighted utilization",
    "94.2%",
    "18,420",
    "33 min avg delivery time",
    "19,941",
    "INR 59,822",
    "95.1",
    "re:596\\s+employees",
    "52,847 orders",
    "117,432",
    "10,000+",
    "SRM University of Science and Technology",
    EMAIL,
  ],
  portfolio: ["88.2%", "11.8%", "18,420", "94.2%", "19,941", "596", "571", "52,847", "117,432", "52K+", "orders processed"],
  "dashboard-fleet": [
    "571", fmt(FACTS.fleet.dailyTrips), "88.2%", "11.8%", "395 bikes, 140 cars, 36 vans", "ACTIVE VENDORS", "re:^8$",
  ],
  "dashboard-logistics": ["18,420", "94.2%", "33 min", "748", "313", "1,628 deliveries"],
  "dashboard-sales": ["52,847", "37,402", "$12.4M", "$234.7", "4.82%", "1.9%"],
  "dashboard-workforce": ["596", "12.4%", "2.3 yrs", "23", "AED 80K", "nine demo projects"],
  "dashboard-bi": ["117,432", "240ms", "2.4 min", "ACTIVE USERS", "re:^32$"],
  "dashboard-lastmile": ["10,000+", "26+"],
};
for (const [p, needles] of Object.entries(PDF_NEEDLES)) {
  const path = `public/pdf/${p}.pdf`;
  if (!existsSync(path) || !pdfToolsReady) continue;
  const text = execFileSync("pdftotext", [path, "-"], { encoding: "utf-8" });
  for (const s of needles) {
    if (s.startsWith("re:")) {
      if (!new RegExp(s.slice(3), "m").test(text)) fail(`${path} missing canonical figure (regex): ${JSON.stringify(s)}`);
    } else if (!text.includes(s)) {
      fail(`${path} missing canonical figure: ${JSON.stringify(s)}`);
    }
  }
}
endSection("per-PDF canonical figures verified against site-facts.json");

// arithmetic reconciliation — the numbers must survive their own math
beginSection();
const fleet = FACTS.fleet;
if (fleet.bikes + fleet.cars + fleet.vans !== fleet.assets) {
  fail(`fleet vehicle counts do not sum: ${fleet.bikes}+${fleet.cars}+${fleet.vans} != ${fleet.assets}`);
}
const assetWeighted = (fleet.bikes * fleet.bikeUtilizationPct + fleet.cars * fleet.carUtilizationPct + fleet.vans * fleet.vanUtilizationPct) / fleet.assets;
if (Math.round(assetWeighted * 10) / 10 !== fleet.utilizationPct) {
  fail(`fleet utilizationPct ${fleet.utilizationPct} is not the asset-weighted value ${assetWeighted.toFixed(1)} of its per-class figures`);
}
if (Math.round((100 - fleet.utilizationPct) * 10) / 10 !== fleet.downtimePct) {
  fail(`fleet downtimePct ${fleet.downtimePct} is not the complement of utilizationPct ${fleet.utilizationPct}`);
}
const lg = FACTS.logisticsDelivery;
const onTimeShare = ((lg.deliveries - lg.delayed - lg.failed) / lg.deliveries) * 100;
if (Math.round(onTimeShare * 10) / 10 !== lg.onTimePct) {
  fail(`logistics onTimePct ${lg.onTimePct} does not equal (deliveries - delayed - failed)/deliveries = ${onTimeShare.toFixed(2)}`);
}
if (lg.delayed + lg.failed > lg.deliveries) {
  fail(`logistics delayed+failed (${lg.delayed + lg.failed}) exceeds deliveries (${lg.deliveries})`);
}
if (lg.largestDelaySliceDeliveries > lg.deliveries) {
  fail(`largest delay slice (${lg.largestDelaySliceDeliveries}) exceeds total deliveries (${lg.deliveries})`);
}
const mis = FACTS.misControlTower;
if (mis.billingCycles < mis.billingMismatches) {
  fail(`billingMismatches (${mis.billingMismatches}) exceeds billingCycles (${mis.billingCycles})`);
}
const sales = FACTS.sales;
const aovAed = Math.round((45500000 / sales.orders));
if (aovAed !== sales.aovAED) {
  fail(`sales aovAED ${sales.aovAED} != 45.5M/orders = ${aovAed}`);
}
// USD revenue is only stated to one decimal ("approx. $12.4M"), so the USD
// AOV must merely re-derive that approximation (within 0.5M of $12.4M),
// not an exact quotient — the dashboard snapshot prints $234.7, and
// 234.7 × 52,847 = $12,403,305 ≈ $12.4M.
const aovUsdImplied = sales.aovUsd * sales.orders;
if (Math.abs(aovUsdImplied - 12400000) > 500000) {
  fail(`sales aovUsd ${sales.aovUsd} implies revenue ${aovUsdImplied.toFixed(0)} — inconsistent with approx. $12.4M`);
}
endSection("arithmetic reconciliation (fleet sum + asset-weighted utilization, on-time denominator, slice bounds, billing bounds, AOV)");

// page-count expectations
beginSection();
const pageExpect = {
  "public/pdf/resume.pdf": 2,
  "public/pdf/portfolio.pdf": 8,
  "public/pdf/dashboard-bi.pdf": 1,
  "public/pdf/dashboard-fleet.pdf": 1,
  "public/pdf/dashboard-logistics.pdf": 1,
  "public/pdf/dashboard-sales.pdf": 1,
  "public/pdf/dashboard-workforce.pdf": 1,
  "public/pdf/dashboard-lastmile.pdf": 1,
};
for (const [path, pages] of Object.entries(pageExpect)) {
  if (!existsSync(path)) continue;
  if (!pdfToolsReady) continue;
  const info = execFileSync("pdfinfo", [path], { encoding: "utf-8" });
  const m = info.match(/Pages:\s+(\d+)/);
  if (!m || Number(m[1]) !== pages) {
    fail(`${path} has ${m ? m[1] : "?"} pages, expected ${pages}`);
  }
}
endSection("page counts verified (resume 2, portfolio 8, dashboard snapshots 1)");

// exact Title + Author metadata on every PDF
beginSection();
const PDF_TITLES = {
  "public/pdf/resume.pdf": "Vaibhav Balan | Data Analyst\u00a0\u2014 Resume",
  "public/pdf/portfolio.pdf": "Vaibhav Balan \u2014 Portfolio | Data Analyst | MIS Analyst | Logistics Operations Analyst",
  "public/pdf/dashboard-bi.pdf": "Enterprise BI Portal Dashboard \u2014 Vaibhav Balan",
  "public/pdf/dashboard-fleet.pdf": "Fleet Operations Dashboard \u2014 Vaibhav Balan",
  "public/pdf/dashboard-logistics.pdf": "Logistics Delivery Performance Dashboard \u2014 Vaibhav Balan",
  "public/pdf/dashboard-sales.pdf": "Real-Time Sales Analytics Dashboard \u2014 Vaibhav Balan",
  "public/pdf/dashboard-workforce.pdf": "Workforce Analytics Dashboard \u2014 Vaibhav Balan",
  "public/pdf/dashboard-lastmile.pdf": "Last-Mile Operations Control Centre \u2014 Vaibhav Balan",
};
for (const [path, expected] of Object.entries(PDF_TITLES)) {
  if (!pdfToolsReady) continue;
  const info = execFileSync("pdfinfo", [path], { encoding: "utf-8" });
  const m = info.match(/^Title:\s*(.*)$/m);
  if (!m || m[1].trim() !== expected) {
    fail(`${path} Title metadata is "${m ? m[1].trim() : "?"}", expected "${expected}"`);
  }
  if (!/^Author:\s+Vaibhav Balan/m.test(info)) fail(`${path} has no Author metadata`);
}
endSection("PDF Title/Author metadata verified (exact titles)");

/* ---------------- 3. canonical figures must exist ---------------- */

beginSection();

const MUST_CONTAIN = [
  {
    file: "public/index-mirror.html",
    literal: [
      "AED 80K",
      "9 × 3",
      "single largest delay slice (1,628 deliveries in that slice)",
      "computed server-side by typed API routes over a seeded simulated dataset",
      "Why UAE demos?",
      "7 end-to-end",
      "amounts in ₹ INR",
      "88.2%",
      "asset-weighted",
      "INR 59,822",
      "17,359 on-time",
    ],
    regex: [/\bsix-module\b/i],
  },
  {
    file: "public/assets/static/chunks/d73cd46463ddf5c7.js",
    literal: [
      'id:"lastmile",title:"Retail E-commerce & Last-Mile',
      'modules:["Overview","Hubs","Vendors","Billing & Payout","Trips & Man-Days","Data Quality"]',
      "AED 80K",
    ],
    regex: [],
  },
  {
    file: "README.md",
    literal: ["generate_portfolio_deck.py", "dashboard-lastmile"],
    regex: [/[Ss]even/, /datasetVersion/],
  },
  {
    file: "src/lib/site-facts.json",
    literal: ["19941", "59822", "95.1", "18420", "80000", "117432", "52847"],
    regex: [],
  },
  {
    file: "src/app/layout.tsx",
    literal: [],
    regex: [/\bsix-module\b/, /\/og-image\.png/],
  },
  {
    file: "public/manifest.webmanifest",
    literal: [],
    regex: [/\bsix-module\b/i],
  },
  {
    file: "scripts/generate_resume.py",
    literal: ["site-facts.json", "fact" /* FACTS identity load */],
    regex: [/\bsix-module\b/i, /19,941/, /INR 59,822/, /95\.1/],
  },
  {
    file: "scripts/generate_portfolio_deck.py",
    literal: ["site-facts.json", "Seven live interactive surfaces"],
    regex: [/\bsix-module\b/i],
  },
  {
    file: "scripts/generate_dashboard_lastmile.py",
    literal: ["site-facts.json", "10,000+", "8 \\u00d7 5"],
    regex: [],
  },
];

for (const { file, literal, regex } of MUST_CONTAIN) {
  const text = existsSync(file) ? readFileSync(file, "utf-8") : "";
  if (!existsSync(file)) fail(`missing file: ${file}`);
  for (const s of literal) {
    if (!text.includes(s)) fail(`${file} missing canonical string: ${JSON.stringify(s)}`);
  }
  for (const re of regex) {
    if (!re.test(text)) fail(`${file} missing canonical pattern: ${re}`);
  }
}
endSection("canonical figures present in surfaces (strict needles, no collapsing)");

/* ---------------- 3.5 chunk syntax gate ----------------
   Every shipped hydration chunk must parse as valid JavaScript — a single
   broken string replacement here kills React hydration for the whole page. */
beginSection();
for (const f of readdirSync("public/assets/static/chunks")) {
  if (!f.endsWith(".js")) continue;
  const path = `public/assets/static/chunks/${f}`;
  try {
    execFileSync(process.execPath, ["--check", path], { stdio: "pipe" });
  } catch (e) {
    fail(`chunk fails to parse: ${path}\n${String(e.stderr).slice(0, 300)}`);
  }
}
endSection("all hydration chunks parse (node --check)");

/* ---------------- 4. module & project count invariants ---------------- */

beginSection();

const mirror = readFileSync("public/index-mirror.html", "utf-8");
const d73 = readFileSync("public/assets/static/chunks/d73cd46463ddf5c7.js", "utf-8");

// (a) the compiled control-tower entry must carry the canonical 6-module list
const sixModuleArrays = d73.split('modules:["Overview","Hubs","Vendors","Billing & Payout","Trips & Man-Days","Data Quality"]').length - 1;
if (sixModuleArrays !== 1) fail(`expected exactly 1 canonical 6-module array in d73 chunk, found ${sixModuleArrays}`);

// (b) module arrays must hold exactly the canonical entries. The Last-Mile
// Control Centre's own 7-tab list ("Hubs & Zones"...) is a different,
// intentional array — both shapes are asserted explicitly.
for (const m of d73.matchAll(/modules:\[([^\]]*)\]/g)) {
  const entries = m[1].split('","').map((s) => s.replace(/^"|"$/g, ""));
  const isStringArray = entries.every((s) => /[A-Za-z]/.test(s));
  if (!isStringArray) continue; // numeric data fields are unrelated
  if (m[1].includes("Trips & Man-Days")) {
    if (JSON.stringify(entries) !== JSON.stringify(MODULES_EXPECTED)) {
      fail(`d73 Control-Tower modules array mismatch: ${JSON.stringify(entries)}`);
    }
  } else if (m[1].includes("Hubs & Zones")) {
    const LASTMILE_TABS = ["Overview", "Orders", "Dispatch", "Hubs & Zones", "Riders", "SLA Alerts", "Analytics"];
    if (JSON.stringify(entries) !== JSON.stringify(LASTMILE_TABS)) {
      fail(`d73 Last-Mile tabs array mismatch: ${JSON.stringify(entries)}`);
    }
  }
}

// (c) the mirror chip strip must render exactly the six canonical modules
const stripStart = mirror.indexOf('aria-label="Control Tower modules"');
if (stripStart === -1) {
  fail('mirror missing "Control Tower modules" chip strip');
} else {
  const strip = mirror.slice(stripStart, mirror.indexOf("</div>", stripStart));
  const labels = [...strip.matchAll(/>([^<]+)<\/span>/g)].map((x) =>
    x[1].replace(/&amp;/g, "&")
  );
  if (JSON.stringify(labels) !== JSON.stringify(MODULES_EXPECTED)) {
    fail(`mirror module chips are ${JSON.stringify(labels)}, expected ${JSON.stringify(MODULES_EXPECTED)}`);
  }
}

// (d) the "six-module" narrative must agree everywhere it appears
for (const f of [
  "public/index-mirror.html",
  "src/app/layout.tsx",
  "public/manifest.webmanifest",
  "scripts/generate_resume.py",
  "scripts/generate_portfolio_deck.py",
]) {
  if (!/\bsix-module\b/i.test(readFileSync(f, "utf-8"))) {
    fail(`${f} lost the "six-module" narrative`);
  }
}

// (e) project count: exactly 7 unique project slugs in the compiled data
const slugs = [...new Set([...d73.matchAll(/slug:"([a-z0-9-]+)"/g)].map((m) => m[1]))];
for (const s of PROJECT_SLUGS_EXPECTED) {
  if (!slugs.includes(s)) fail(`project slug "${s}" missing from compiled project data (found: ${slugs.join(", ")})`);
}
if (slugs.length !== 7) fail(`expected 7 unique project slugs in chunk, found ${slugs.length}: ${slugs.join(", ")}`);
endSection(`module count (6) and project count (7) invariant across facts, mirror and chunks`);

/* ---------------- 5. domain parity ---------------- */

beginSection();

// baked runtime constant
const siteUrl = readFileSync("src/lib/site-url.ts", "utf-8");
const baked = siteUrl.match(/BAKED_DOMAIN\s*=\s*"([^"]+)"/);
if (!baked || baked[1] !== DOMAIN) {
  fail(`src/lib/site-url.ts BAKED_DOMAIN is "${baked ? baked[1] : "?"}", expected "${DOMAIN}"`);
}
// PDF generators
for (const f of [
  "scripts/generate_resume.py",
  "scripts/generate_portfolio_deck.py",
  "scripts/generate_dashboard_lastmile.py",
]) {
  const text = readFileSync(f, "utf-8");
  if (!text.includes("site-facts.json")) fail(`${f} no longer loads src/lib/site-facts.json`);
  if (text.includes(`SITE = "https://`)) fail(`${f} hardcodes SITE instead of loading site-facts.json`);
}
const urlsScript = readFileSync("scripts/patch-pdf-urls.py", "utf-8");
const newHost = urlsScript.match(/NEW_HOST\s*=\s*"([^"]+)"/);
if (!newHost || newHost[1] !== DOMAIN) {
  fail(`scripts/patch-pdf-urls.py NEW_HOST is "${newHost ? newHost[1] : "?"}", expected "${DOMAIN}"`);
}
// mirror metadata
for (const needle of [
  `<link rel="canonical" href="${SITE_URL}"`,
  `property="og:url" content="${SITE_URL}"`,
]) {
  if (!mirror.includes(needle)) fail(`mirror metadata missing: ${needle}`);
}
endSection(`domain parity: facts == site-url.ts == generators == mirror metadata (${DOMAIN})`);

/* ---------------- 6. mirror structure: ids, anchors, assets, links ---------------- */

beginSection();

// (a) duplicate id scan
const ids = [...mirror.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const dupIds = [...new Set(ids.filter((v, i) => ids.indexOf(v) !== i))];
if (dupIds.length > 0) fail(`mirror has duplicate HTML ids: ${dupIds.join(", ")}`);
if ((mirror.match(/id="contact-status"/g) || []).length !== 1) {
  fail('mirror must contain exactly one id="contact-status" live region');
}
endSection(`no duplicate HTML ids in mirror (${ids.length} ids)`);

// (b) every in-page anchor must resolve to an existing id
const anchors = [...new Set([...mirror.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]))];
const missingAnchors = anchors.filter((a) => !ids.includes(a));
if (missingAnchors.length > 0) fail(`mirror anchors with no target id: ${missingAnchors.join(", ")}`);
endSection(`all ${anchors.length} in-page anchors resolve`);

// (c) local asset references must exist on disk
const assetRefs = new Set();
for (const m of mirror.matchAll(/(?:src|href)="(\/[^"?#]*)"/g)) assetRefs.add(m[1]);
for (const m of mirror.matchAll(/\/(?:assets|screenshots)\/[^\s",)\\]+/g)) assetRefs.add(m[0].replace(/\\/g, ""));
const missingAssets = [];
for (const ref of assetRefs) {
  if (ref.startsWith("/pdf/")) continue; // handled by the rewrite map below
  if (ref.startsWith("/api/") || ref.startsWith("/dashboard/")) continue; // app routes (verified by check-routes)
  const p = `public${ref}`;
  if (!existsSync(p)) missingAssets.push(ref);
}
if (missingAssets.length > 0) fail(`mirror references missing assets: ${missingAssets.slice(0, 10).join(", ")}`);
endSection(`all ${assetRefs.size} local asset references exist in public/`);

// (d) every /pdf link maps to one of the 8 canonical PDFs
const pdfLinks = [...new Set([...mirror.matchAll(/href="(\/pdf\/[^"?#]+)/g)].map((m) => m[1]))];
for (const l of pdfLinks) {
  if (!PDFS.some((p) => l === `/pdf/${p}.pdf`)) fail(`mirror links unknown PDF: ${l}`);
}
endSection(`mirror /pdf links map to the 8 canonical PDFs (${pdfLinks.length} distinct)`);

// (e) external links: no stale hosts, whitelisted destinations only
const external = [...new Set([...mirror.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]))];
const ALLOWED_EXTERNAL = [SITE_URL, `https://${DOMAIN}`, "https://wa.me/919876880475", "https://schema.org"];
for (const u of external) {
  if (!ALLOWED_EXTERNAL.some((a) => u === a || u.startsWith(a + "/") || u.startsWith(a + "#"))) {
    fail(`mirror external link outside whitelist: ${u}`);
  }
}
endSection(`external links whitelisted (${external.length} links)`);

// (f) accessibility wiring in the mirror
if (!mirror.includes('aria-label="Toggle menu"') || !mirror.includes("aria-expanded")) {
  fail("mirror mobile menu lost aria-label/aria-expanded wiring");
}
if (!mirror.includes('href="#main-content"')) fail("mirror lost the skip-to-content link");
if (!mirror.includes('aria-live="polite"')) fail("mirror lost the contact-form aria-live region");
endSection("mirror a11y wiring present (menu aria-expanded, skip link, live region)");

/* ---------------- 7. structural parity mirror <-> chunks ---------------- */

beginSection();

// the mirror card and the chunk entry must exist together (P7 findable)
const mirrorCard = (mirror.match(/alt="Live preview of the Retail E-commerce &amp; Last-Mile/g) || []).length;
const chunkEntry = (d73.match(/id:"lastmile",title:"Retail E-commerce & Last-Mile/g) || []).length;
if (mirrorCard !== 2) fail(`expected 2 lastmile preview images in mirror (projects + dashboards), found ${mirrorCard}`);
if (chunkEntry !== 1) fail(`expected 1 lastmile e8 entry in chunk, found ${chunkEntry}`);
endSection("Project 7 card parity between mirror and chunk");

// resume link dispositions
if (!mirror.includes('href="/pdf/resume.pdf?download=1" download="Vaibhav_Balan_Resume.pdf"')) {
  fail("mirror resume download links missing ?download=1");
}
if (d73.split('href:"/pdf/resume.pdf?download=1",onClick:eh("/pdf/resume.pdf?download=1")').length - 1 !== 3) {
  fail("chunk resume download links missing ?download=1 (expected 3)");
}
endSection("resume inline/download link split verified");

/* ---------------- 8. generated artifacts must be fresh ----------------
   Every artifact must exist and be newer than the script that generates it.
   The success line below is printed ONLY when every freshness check passed —
   a failed loop must never be followed by an "ok" claiming freshness.
   Missing generators are reported as failures instead of crashing the
   whole gate with an uncaught ENOENT. */

beginSection();

const mtime = (p) => statSync(p).mtimeMs;
const freshness = [
  ["public/pdf/resume.pdf", "scripts/generate_resume.py", "bun run build:pdfs (generate_resume.py)"],
  ["public/pdf/portfolio.pdf", "scripts/generate_portfolio_deck.py", "bun run build:pdfs (generate_portfolio_deck.py)"],
  ["public/pdf/dashboard-lastmile.pdf", "scripts/generate_dashboard_lastmile.py", "bun run build:pdfs (generate_dashboard_lastmile.py)"],
  ["public/pdf/dashboard-bi.pdf", "scripts/rectify-snapshot-pdfs.py", "bun run build:pdfs (rectify-snapshot-pdfs.py)"],
  ["public/pdf/dashboard-fleet.pdf", "scripts/rectify-snapshot-pdfs.py", "bun run build:pdfs (rectify-snapshot-pdfs.py)"],
  ["public/pdf/dashboard-logistics.pdf", "scripts/rectify-snapshot-pdfs.py", "bun run build:pdfs (rectify-snapshot-pdfs.py)"],
  ["public/pdf/dashboard-sales.pdf", "scripts/rectify-snapshot-pdfs.py", "bun run build:pdfs (rectify-snapshot-pdfs.py)"],
  ["public/pdf/dashboard-workforce.pdf", "scripts/rectify-snapshot-pdfs.py", "bun run build:pdfs (rectify-snapshot-pdfs.py)"],
  ["public/og-image.png", "scripts/generate-icons.mjs", "node scripts/generate-icons.mjs"],
  ["public/og-lastmile.png", "scripts/generate-icons.mjs", "node scripts/generate-icons.mjs"],
  // dashboard screenshots are re-captured from the live site by
  // regen-screenshots.py (captures stored in scripts/captures/)
  ["public/screenshots/fleet.png", "scripts/regen-screenshots.py", "python3 scripts/regen-screenshots.py --apply"],
  ["public/screenshots/logistics.png", "scripts/regen-screenshots.py", "python3 scripts/regen-screenshots.py --apply"],
  ["public/screenshots/sales.png", "scripts/regen-screenshots.py", "python3 scripts/regen-screenshots.py --apply"],
  ["public/screenshots/workforce.png", "scripts/regen-screenshots.py", "python3 scripts/regen-screenshots.py --apply"],
  ["public/screenshots/lastmile.png", "scripts/regen-screenshots.py", "python3 scripts/regen-screenshots.py --apply"],
];

let freshnessChecked = 0;
let freshnessFailed = 0;
for (const [artifact, generator, howTo] of freshness) {
  freshnessChecked++;
  if (!existsSync(artifact)) {
    fail(`missing generated artifact: ${artifact} — recreate it with: ${howTo}`);
    freshnessFailed++;
    continue;
  }
  if (!existsSync(generator)) {
    fail(`missing generator script: ${generator} (cannot verify freshness of ${artifact})`);
    freshnessFailed++;
    continue;
  }
  if (mtime(artifact) < mtime(generator)) {
    fail(`${artifact} is older than ${generator} — regenerate it: ${howTo}`);
    freshnessFailed++;
  }
}

// Honest freshness verdict: success ONLY when all checks passed.
if (freshnessChecked > 0 && freshnessFailed === 0) {
  ok(`all ${freshnessChecked} generated artifacts (PDFs + OG images) are newer than their generators`);
} else if (freshnessFailed > 0) {
  console.error(
    `--   generated-artifact freshness: ${freshnessFailed}/${freshnessChecked} check(s) failed — regenerate the artifacts listed above, then re-run this gate`
  );
}

/* ---------------- 9. required repo assets ---------------- */

beginSection();

const REQUIRED = [
  "public/index-mirror.html",
  "public/manifest.webmanifest",
  "public/robots.txt",
  "public/icon.svg",
  "public/favicon.ico",
  "public/og-image.png",
  "public/og-lastmile.png",
  ...PDFS.map((p) => `public/pdf/${p}.pdf`),
];
for (const r of REQUIRED) {
  if (!existsSync(r)) fail(`required asset missing: ${r}`);
}
const chunkCount = readdirSync("public/assets/static/chunks").filter((f) => f.endsWith(".js")).length;
if (chunkCount < 15) fail(`expected >= 15 compiled chunks, found ${chunkCount}`);
endSection(`required assets present (mirror, manifest, icons, OG, ${PDFS.length} PDFs, ${chunkCount} chunks)`);

/* ---------------- verdict ---------------- */

console.log(
  failures === 0
    ? "\nCONSISTENCY CHECK PASSED"
    : `\n${failures} CONSISTENCY CHECK(S) FAILED`
);
process.exit(failures === 0 ? 0 : 1);
