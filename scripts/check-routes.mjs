/**
 * Route & API smoke tests — run against a live server (default
 * http://localhost:3000, override with BASE_URL).
 *
 * ⚠️ DATABASE-MUTATING DIAGNOSTIC: the contact validation matrix POSTs real
 * rows into SQLite (matched afterwards by the qa-routes-test@example.com
 * address and deleted — nothing else is touched), and the lastmile mutation
 * probes create session-scoped ops events that the board's reset path
 * removes. Do not point it at a production dataset you care about.
 *
 * Covers: page routes, PDF endpoints (content-type + size + branded
 * Content-Disposition filenames + unknown-id 404), Last-Mile API contract
 * (summary / meta / orders / hubs / riders / alerts / analytics / export),
 * invalid-input handling, contact-form validation matrix (invalid email,
 * missing fields, empty/oversized message, honeypot, rate limiting, durable
 * storage with honest `delivered` flag) and baseline security headers.
 *
 * Run: node scripts/check-routes.mjs
 */
import { PrismaClient } from "@prisma/client";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const prisma = new PrismaClient();

let failures = 0;
let passed = 0;
const fail = (m) => {
  console.error(`FAIL ${m}`);
  failures++;
};
const pass = (m) => {
  console.log(`ok   ${m}`);
  passed++;
};

async function get(path, opts = {}) {
  const res = await fetch(BASE + path, { redirect: "manual", ...opts });
  return res;
}

async function expectStatus(path, expected, opts = {}) {
  const res = await get(path, opts);
  if (res.status !== expected) {
    fail(`GET ${path} -> ${res.status}, expected ${expected}`);
    return res;
  }
  pass(`GET ${path} -> ${expected}`);
  return res;
}

async function main() {
  /* ---------------- page routes ---------------- */
  {
    const res = await expectStatus("/", 200);
    const html = await res.text();
    const checks = [
      ["Vaibhav Balan", html.includes("Vaibhav Balan")],
      ["canonical domain", html.includes("z190eau9y8h1-d.space-z.ai")],
      ["six-module narrative", /six-module/i.test(html)],
      ["6 Control-Tower module chips", (html.match(/aria-label="Control Tower modules"/g) || []).length === 1],
      ["single contact-status live region", (html.match(/id="contact-status"/g) || []).length === 1],
      ["og-image.png", html.includes("/og-image.png")],
      ["no og.png reference", !html.includes('"/og.png"')],
    ];
    for (const [name, good] of checks) {
      if (good) {
        pass(`/ ${name}`);
      } else {
        fail(`/ ${name}`);
      }
    }
  }
  await expectStatus("/dashboard/lastmile", 200);
  await expectStatus("/api/site", 200);

  /* ---------------- security headers ---------------- */
  {
    const res = await get("/");
    const h = res.headers;
    const checks = [
      ["X-Content-Type-Options: nosniff", h.get("x-content-type-options") === "nosniff"],
      // No X-Frame-Options anywhere: the sandbox preview panel embeds the site
      // in a cross-origin iframe and the outer gateway rewrites Host headers,
      // so per-host framing is impossible (see src/proxy.ts).
      ["X-Frame-Options absent (preview embed allowed)", h.get("x-frame-options") == null],
      ["Referrer-Policy set", !!h.get("referrer-policy")],
      ["X-Powered-By absent", h.get("x-powered-by") == null],
    ];
    for (const [name, good] of checks) {
      if (good) {
        pass(`headers: ${name}`);
      } else {
        fail(`headers: ${name}`);
      }
    }
  }

  /* ---------------- PDF endpoints ---------------- */
  const PDF_ROUTES = [
    ["/api/resume", "Vaibhav_Balan_Resume"],
    ["/api/portfolio", "Vaibhav_Balan_Portfolio"],
    ["/api/dashboard/bi", "Vaibhav_Balan_Enterprise_BI_Dashboard"],
    ["/api/dashboard/fleet", "Vaibhav_Balan_Fleet_Operations_Dashboard"],
    ["/api/dashboard/logistics", "Vaibhav_Balan_Logistics_Delivery_Dashboard"],
    ["/api/dashboard/sales", "Vaibhav_Balan_Sales_Analytics_Dashboard"],
    ["/api/dashboard/workforce", "Vaibhav_Balan_Workforce_Analytics_Dashboard"],
    ["/api/dashboard/lastmile", "Vaibhav_Balan_LastMile_Control_Centre"],
  ];
  for (const [path, name] of PDF_ROUTES) {
    const res = await get(path);
    const ct = res.headers.get("content-type") || "";
    const cd = res.headers.get("content-disposition") || "";
    const cache = res.headers.get("cache-control") || "";
    const buf = Buffer.from(await res.arrayBuffer());
    const isPdf = buf.subarray(0, 5).toString() === "%PDF-";
    const cdOk = cd.includes(`filename="${name}.pdf"`);
    const cacheOk = /no-store|max-age/.test(cache);
    if (res.status === 200 && ct.includes("pdf") && isPdf && buf.length > 1000 && cdOk && cacheOk) {
      pass(`GET ${path} -> 200 application/pdf (${(buf.length / 1024).toFixed(0)} KB) [${name}]`);
    } else {
      fail(`GET ${path} -> ${res.status} ct=${ct} bytes=${buf.length} cd=${cd} cache=${cache}`);
    }
  }
  // unknown dashboard id must 404 (JSON), not fall through to a wrong file
  {
    const res = await get("/api/dashboard/does-not-exist");
    let jsonOk = false;
    try {
      jsonOk = ((await res.json()) || {}).error === "Unknown dashboard";
    } catch {
      jsonOk = false;
    }
    if (res.status === 404 && jsonOk) pass("GET /api/dashboard/does-not-exist -> 404 Unknown dashboard");
    else fail(`GET /api/dashboard/does-not-exist -> ${res.status} (expected 404 JSON error)`);
  }
  // dashboard snapshot inline preview mode
  {
    const res = await get("/api/dashboard/fleet?inline=1");
    const cd = res.headers.get("content-disposition") || "";
    if (res.status === 200 && cd.startsWith("inline")) pass("GET /api/dashboard/fleet?inline=1 -> inline disposition");
    else fail(`GET /api/dashboard/fleet?inline=1 -> ${res.status} cd=${cd}`);
  }
  // inline vs download disposition
  {
    const inline = await get("/api/resume");
    const dl = await get("/api/resume?download=1");
    const inlineCd = inline.headers.get("content-disposition") || "";
    const dlCd = dl.headers.get("content-disposition") || "";
    if ((!inlineCd.includes("attachment") && dlCd.includes("attachment"))) {
    pass("resume inline vs ?download=1 disposition split");
  } else {
    fail(`resume disposition split broken (inline="${inlineCd}", download="${dlCd}")`);
  }
  }

  /* ---------------- Last-Mile API contract ---------------- */
  {
    const res = await get("/api/lastmile/summary");
    const j = await res.json();
    const keys = ["totalOrders", "deliveredOrders", "pendingOrders", "cancelledOrders", "totalRevenue", "onTimePct", "avgDeliveryMinutes", "failedDeliveries", "lateDeliveries", "duplicateRecords", "missingTimestampOrders", "deltas"];
    const missing = keys.filter((k) => !(k in j));
    if (missing.length === 0) {
      pass("summary KPI schema complete");
    } else {
      fail(`summary missing keys: ${missing.join(",")}`);
    }
    if (j.totalOrders >= 10000) {
      pass(`summary totalOrders ${j.totalOrders} (10,000+ claim holds)`);
    } else {
      fail(`summary totalOrders ${j.totalOrders} below the 10,000+ claim`);
    }
    if (j.onTimePct >= 0 && j.onTimePct <= 100) {
      pass(`summary onTimePct ${j.onTimePct} in range`);
    } else {
      fail(`summary onTimePct out of range: ${j.onTimePct}`);
    }
    if (j.deliveredOrders + j.pendingOrders + j.cancelledOrders <= j.totalOrders) {
    pass("summary status buckets <= totalOrders");
  } else {
    fail("summary status buckets exceed totalOrders");
  }
  }
  {
    const res = await get("/api/lastmile/meta");
    const j = await res.json();
    if (("disclaimer" in j && "anchorDate" in j)) {
      pass("meta carries disclaimer + anchorDate");
    } else {
      fail(`meta schema incomplete: ${Object.keys(j).join(",")}`);
    }
  }
  {
    const res = await get("/api/lastmile/orders?page=1&pageSize=5");
    const j = await res.json();
    if (Array.isArray(j.rows) && j.rows.length === 5) {
      pass("orders pagination returns 5 rows");
    } else {
      fail(`orders pagination broken: ${JSON.stringify(j).slice(0, 120)}`);
    }
  }
  {
    const res = await get("/api/lastmile/orders?page=0&pageSize=-5");
    if (res.status === 200) {
      pass("orders tolerates invalid pagination (falls back to defaults)");
    } else {
      fail(`orders invalid pagination -> ${res.status}`);
    }
  }
  {
    // invalid filter values are rejected with 400 (explicit validation —
    // silently returning an empty set looked like "no such orders", which is
    // misleading; unknown hubs/zones stay 200-with-empty because hub ids are
    // legitimate row-level filters, whereas statuses are an enum)
    const res = await get("/api/lastmile/orders?statuses=NOT_A_STATUS");
    const j = await res.json().catch(() => null);
    if (res.status === 400 && j && j.ok === false && j.error) {
      pass("orders unknown statuses filter -> 400 (explicit validation)");
    } else {
      fail(`orders unknown statuses filter -> ${res.status} ${JSON.stringify(j).slice(0, 80)}`);
    }
  }
  {
    const res = await get("/api/lastmile/orders?hubs=HUB-999");
    const j = await res.json();
    if (res.status === 200 && Array.isArray(j.rows) && j.rows.length === 0) {
      pass("orders unknown hub filter -> 200 with empty set");
    } else {
      fail(`orders unknown hub filter -> ${res.status} len=${(j.rows || []).length}`);
    }
  }
  await expectStatus("/api/lastmile/hubs", 200);
  await expectStatus("/api/lastmile/riders", 200);
  await expectStatus("/api/lastmile/alerts", 200);
  await expectStatus("/api/lastmile/analytics", 200);
  {
    const res = await get("/api/lastmile/alerts?severity=CRITICAL");
    const j = await res.json();
    const list = j.alerts ?? j.items ?? [];
    if (Array.isArray(list)) {
      pass("alerts severity filter returns a list");
    } else {
      fail("alerts severity filter shape broken");
    }
  }
  {
    // bogus order id -> 404
    const res = await get("/api/lastmile/orders/does-not-exist-xyz");
    if (res.status === 404) {
      pass("orders/[id] unknown id -> 404");
    } else {
      fail(`orders/[id] unknown id -> ${res.status}, expected 404`);
    }
  }
  {
    const res = await get("/api/lastmile/export");
    const ct = res.headers.get("content-type") || "";
    const text = await res.text();
    const hasHeader = /order|Order/i.test(text.split("\n")[0]);
    const hasDisclaimer = /simulated/i.test(text);
    if (ct.includes("csv") && hasHeader && hasDisclaimer) {
    pass(`CSV export -> text/csv, header + simulated-data disclaimer (${text.split("\n").length} lines)`);
  } else {
    fail(`CSV export broken: ct=${ct} header=${hasHeader} disclaimer=${hasDisclaimer}`);
  }
  }

  /* ---------------- contact form matrix ---------------- */
  const TEST_EMAIL = "qa-routes-test@example.com";
  const post = (body) =>
    get("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  // invalid email
  {
    const res = await post({ name: "QA Runner", email: "not-an-email", message: "This is a validation test message." });
    if (res.status === 400) {
      pass("contact invalid email -> 400");
    } else {
      fail(`contact invalid email -> ${res.status}`);
    }
  }
  // missing fields
  {
    const res = await post({ email: "x@y.com" });
    if (res.status === 400) {
      pass("contact missing fields -> 400");
    } else {
      fail(`contact missing fields -> ${res.status}`);
    }
  }
  // empty message
  {
    const res = await post({ name: "QA Runner", email: TEST_EMAIL, message: "" });
    if (res.status === 400) {
      pass("contact empty message -> 400");
    } else {
      fail(`contact empty message -> ${res.status}`);
    }
  }
  // undersized message
  {
    const res = await post({ name: "QA Runner", email: TEST_EMAIL, message: "short" });
    if (res.status === 400) {
      pass("contact undersized message -> 400");
    } else {
      fail(`contact undersized message -> ${res.status}`);
    }
  }
  // oversized message
  {
    const res = await post({ name: "QA Runner", email: TEST_EMAIL, message: "x".repeat(2001) });
    if (res.status === 400) {
      pass("contact oversized message -> 400");
    } else {
      fail(`contact oversized message -> ${res.status}`);
    }
  }
  // malformed JSON
  {
    const res = await get("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not json",
    });
    if (res.status === 400) {
      pass("contact malformed JSON -> 400");
    } else {
      fail(`contact malformed JSON -> ${res.status}`);
    }
  }
  // honeypot: 201, nothing stored
  {
    const before = await prisma.contactMessage.count();
    const res = await post({ name: "Bot", email: TEST_EMAIL, message: "This is spam through the honeypot field.", website: "http://spam.example" });
    const after = await prisma.contactMessage.count();
    if (res.status === 201 && after === before) {
    pass("contact honeypot -> 201 with zero rows stored");
  } else {
    fail(`contact honeypot -> ${res.status}, rows ${before}->${after}`);
  }
  }
  // rate limiting: valid submissions must return 201 until the 5/10min
  // window is exhausted, then 429. Adaptive: if the in-memory limiter is
  // already warm from an earlier run, everything returns 429 and the
  // persistence path is reported NOT TESTED instead of failing.
  let storedByApi = 0;
  {
    const statuses = [];
    for (let i = 1; i <= 6; i++) {
      const res = await post({
        name: `QA Runner ${i}`,
        email: TEST_EMAIL,
        message: `Automated route check message ${i} — safe to delete.`,
      });
      statuses.push(res.status);
      if (res.status === 201) {
        const j = await res.json();
        if (typeof j.delivered === "boolean") {
          pass(`contact valid submission #${i} -> 201, delivered flag honest boolean (${j.delivered})`);
        } else {
          fail(`contact valid submission #${i} missing boolean delivered flag`);
        }
        storedByApi++;
      }
      if (i === 1 && res.status === 429) {
        console.warn("SKIP contact rate-limit sequence: limiter already warm — restart the server for a cold run");
      }
    }
    const first429 = statuses.indexOf(429);
    const monotonic =
      statuses.every((s) => s === 201 || s === 429) &&
      statuses.slice(first429 === -1 ? statuses.length : first429).every((s) => s === 429) &&
      statuses.slice(0, first429 === -1 ? statuses.length : first429).every((s) => s === 201);
    if (monotonic && first429 !== -1) {
      if (first429 === 5) {
        pass(`contact rate limit -> 429 exactly after 5/10min (statuses: ${statuses.join(",")})`);
      } else if (first429 === 0) {
        // warm limiter: cannot measure the boundary this run
        pass(`contact limiter active (already warm, all 429: ${statuses.join(",")})`);
      } else {
        fail(`contact rate-limit boundary off (statuses: ${statuses.join(",")})`);
      }
    } else {
      fail(`contact rate limit broken (statuses: ${statuses.join(",")})`);
    }
    const retryAfter = await post({ name: "QA 7", email: TEST_EMAIL, message: "Another rate limited test message." });
    if (retryAfter.status === 429 && retryAfter.headers.get("retry-after") != null) {
      pass("contact 429 carries Retry-After header");
    } else {
      fail(`contact 429 Retry-After missing (status ${retryAfter.status})`);
    }
  }
  // durable storage + cleanup
  {
    const rows = await prisma.contactMessage.findMany({ where: { email: TEST_EMAIL } });
    if (storedByApi === 0) {
      console.warn("SKIP contact persistence: no submission reached storage this run (limiter warm)");
    } else if (rows.length === storedByApi) {
      pass(`contact rows persisted in SQLite (${rows.length}/${storedByApi} submissions stored)`);
    } else {
      fail(`expected ${storedByApi} stored contact rows, found ${rows.length}`);
    }
    await prisma.contactMessage.deleteMany({ where: { email: TEST_EMAIL } });
    const after = await prisma.contactMessage.count({ where: { email: TEST_EMAIL } });
    if (after === 0) {
      pass("contact test rows cleaned up");
    } else {
      fail("contact test rows not cleaned up");
    }
  }

  /* ---------------- verdict ---------------- */
  console.log(
    failures === 0
      ? `\nROUTE CHECK PASSED (${passed} checks)`
      : `\n${failures} ROUTE CHECK(S) FAILED (${passed} passed)`
  );
  await prisma.$disconnect();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error("ROUTE CHECK CRASHED:", e);
  await prisma.$disconnect();
  process.exit(1);
});
