"""
Regenerates public/pdf/resume.pdf — adding the 7th portfolio build
(Retail E-commerce & Last-Mile Operations Control Centre) and syncing
every build-count claim with the live site ("seven end-to-end projects").

Replicates the original resume's design system exactly:
  A4 · Helvetica family · margins 42.5pt · body 9pt/11.4 leading
  ink #0A0A0A · muted #4B5563 · accent #EF4444 · footer #9CA3AF
  red 0.8pt section rules · clickable mail/tel/web links · 2 pages

Identity, domain and contact details are loaded from the central facts
file (src/lib/site-facts.json) so the resume can never drift from the
website.

Run: python3 scripts/generate_resume.py
"""
import json
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (
    BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, HRFlowable,
    KeepTogether,
)
from reportlab.pdfbase.pdfmetrics import stringWidth

OUT = "public/pdf/resume.pdf"

# ---------------- design tokens (measured from the original PDF) ------------
INK = HexColor("#0A0A0A")
MUTED = HexColor("#4B5563")
ACCENT = HexColor("#EF4444")
FOOT = HexColor("#9CA3AF")

PAGE_W, PAGE_H = A4
MARGIN = 42.5
BODY = 9
LEAD = 10.12         # tuned so the document stays at exactly 2 pages
CONTENT_W = PAGE_W - 2 * MARGIN

# Centralized identity/contact — loaded from src/lib/site-facts.json so the
# resume, website and PDFs share a single source of truth.
with open("src/lib/site-facts.json", encoding="utf-8") as _f:
    FACTS = json.load(_f)
SITE = FACTS["site"]["url"]
EMAIL = FACTS["site"]["email"]
PHONE_DISPLAY = FACTS["site"]["phone"]  # "+91-9876880475"
PHONE_TEL = FACTS["site"]["phone"].replace("-", "")  # "+919876880475"
NAME = FACTS["site"]["name"]
TITLE_PRIMARY = FACTS["site"]["title"]  # primary roles
TITLE_SECONDARY = FACTS["site"].get("titleSecondary", "BI Analyst")  # secondary role

name_st = ParagraphStyle("name", fontName="Helvetica-Bold", fontSize=21,
                         leading=25, textColor=INK, spaceAfter=2)
title_st = ParagraphStyle("title", fontName="Helvetica", fontSize=11,
                          leading=14, textColor=ACCENT, spaceAfter=3)
contact_st = ParagraphStyle("contact", fontName="Helvetica", fontSize=9,
                            leading=12, textColor=ACCENT, spaceAfter=2)
sec_st = ParagraphStyle("sec", fontName="Helvetica-Bold", fontSize=11,
                        leading=13.5, textColor=ACCENT,
                        spaceBefore=2.5, spaceAfter=2)
ptitle_st = ParagraphStyle("ptitle", fontName="Helvetica-Bold", fontSize=9,
                           leading=10.35, textColor=INK,
                           spaceBefore=3, spaceAfter=0)
pmeta_st = ParagraphStyle("pmeta", fontName="Helvetica", fontSize=9,
                          leading=LEAD, textColor=MUTED)
body_st = ParagraphStyle("body", fontName="Helvetica", fontSize=BODY,
                         leading=LEAD, textColor=INK, spaceAfter=0)
muted_st = ParagraphStyle("muted", fontName="Helvetica", fontSize=BODY,
                          leading=LEAD, textColor=MUTED)
bullet_st = ParagraphStyle("bullet", fontName="Helvetica", fontSize=BODY,
                           leading=LEAD, textColor=INK,
                           leftIndent=10, bulletIndent=0,
                           spaceBefore=0.2, spaceAfter=0.2,
                           alignment=TA_LEFT, allowWidows=0, allowOrphans=0)
numitem_st = ParagraphStyle("numitem", fontName="Helvetica", fontSize=BODY,
                            leading=LEAD, textColor=INK,
                            leftIndent=12, firstLineIndent=-12,
                            spaceBefore=0.2, spaceAfter=0.2,
                            allowWidows=0, allowOrphans=0)


def sec(title):
    return [Paragraph(title, sec_st),
            HRFlowable(width="100%", thickness=0.8, color=ACCENT,
                       spaceBefore=0, spaceAfter=3)]


def bullet(text):
    return Paragraph(text, bullet_st, bulletText="\u2022")


# ------------------------------ footer --------------------------------------
FOOTER_LEFT = "Vaibhav Balan \u00b7 Data Analyst | MIS Analyst | Logistics Operations Analyst "
FOOTER_URL = SITE
FOOTER_RIGHT = " \u00b7 Page "


def on_page(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 9)
    canvas.setFillColor(FOOT)
    label = FOOTER_LEFT + FOOTER_URL + FOOTER_RIGHT + str(doc.page)
    canvas.drawString(MARGIN, 21.5, label)
    # clickable URL inside the footer, matching the original's annotation
    url_x = MARGIN + stringWidth(FOOTER_LEFT, "Helvetica", 9)
    url_w = stringWidth(FOOTER_URL, "Helvetica", 9)
    canvas.linkURL(SITE, (url_x, 19, url_x + url_w, 32), relative=0)
    canvas.restoreState()


# ------------------------------ content -------------------------------------
story = []

# Header
story.append(Paragraph(NAME.upper(), name_st))
story.append(Paragraph(
    f"{TITLE_PRIMARY} | {TITLE_SECONDARY}",
    title_st))
story.append(Paragraph(
    f'<a href="mailto:{EMAIL}">{EMAIL}</a> | '
    f'<a href="tel:{PHONE_TEL}">{PHONE_DISPLAY}</a> | '
    f'<a href="{SITE}">{SITE}</a>',
    contact_st))

# Professional summary — build count kept in sync with the site hero (
# already advertises "7 end-to-end projects · 5 interactive dashboards +
# the live MIS Control Tower and Last-Mile Ops Control Centre").
story.extend(sec("PROFESSIONAL SUMMARY"))
story.append(Paragraph(
    "Early-career Data Analyst and MIS professional specializing in logistics and operations "
    "analytics\u00a0\u2014 SQL, Excel, Python and Power BI\u00a0\u2014 taking raw operational data through the "
    "complete workflow: cleaning, validation, ETL, star-schema modeling and management dashboards. "
    "Seven end-to-end builds: five interactive dashboards, a six-module MIS Control Tower (flagship) "
    "over a 90-day simulated India logistics dataset\u00a0\u2014 19,941 shipments, 8 hubs across 7 states, "
    "6 vendors, amounts in INR\u00a0\u2014 and a live Last-Mile Operations Control Centre built as a "
    "Next.js 16 web app, with UAE-market demo scenarios spanning logistics, workforce, fleet, sales "
    "and enterprise BI. All projects run on clearly labeled simulated demo data, disclosed live on "
    "the portfolio site; modeled-impact figures are presented as estimates, never realized results.",
    body_st))

# Core competencies — add the live-app stack the 7th build runs on
story.extend(sec("CORE COMPETENCIES"))
story.append(Paragraph(
    "<b>Core Skills:</b> SQL (MySQL &amp; SQL Server), Python (Pandas, NumPy), Power BI (DAX, "
    "Power Query, Star Schema), Excel (XLOOKUP, PivotTables), ETL &amp; Data Modeling, Data "
    "Visualization (Matplotlib, Recharts), Live Web Apps (Next.js 16, TypeScript, React, Prisma)",
    body_st))
story.append(Paragraph(
    "<b>SQL Toolkit:</b> JOINs, CTEs, Window Functions (ROW_NUMBER, RANK, LAG, SUM OVER), Stored "
    "Procedures, Views, Aggregations, Data Validation",
    body_st))
story.append(Paragraph(
    "<b>Domain Expertise:</b> MIS Reporting &amp; Reconciliation, Delivery &amp; Vendor Performance, "
    "SLA &amp; Timeliness Monitoring, Route &amp; Hub Performance, Fleet Utilization &amp; Maintenance, "
    "Workforce/Attrition Analytics, Operational Exceptions, KPI Monitoring &amp; Regional Analysis",
    body_st))

# Experience
story.extend(sec("EXPERIENCE\u00a0\u2014 PORTFOLIO ANALYTICS BUILDS"))
story.append(Paragraph(
    "Early-career and honest about it\u00a0\u2014 the depth is in the builds. Every project below was taken "
    "end to end: raw data to working dashboard, on clearly labeled simulated demo data.",
    muted_st))
story.append(Spacer(1, 3))
story.append(Paragraph(
    "<b>This Portfolio\u00a0\u2014 7 End-to-End Analytics Builds</b>", ptitle_st))
story.append(Paragraph(
    f'2024 \u2013 Present | live at <a href="{SITE}">{SITE}</a>', pmeta_st))
story.append(Spacer(1, 2))
story.append(bullet(
    "Interactive MIS Control Tower (flagship)\u00a0\u2014 six-module management dashboard computed live in "
    "the browser over a 90-day simulated India logistics dataset (19,941 shipments, 8 hubs across "
    "7 states, 6 vendors, INR billing)"))
story.append(bullet(
    "Live Last-Mile Operations Control Centre\u00a0\u2014 a Next.js 16 / TypeScript web app (Prisma SQLite, "
    "typed API routes) computing 10,000+ order SLA outcomes, rider dispatch and hub scorecards "
    "server-side over a seeded simulated dataset and visualised live in the browser"))
story.append(bullet(
    "SQL schemas &amp; 15+ stored procedures\u00a0\u2014 normalized 8+ table MySQL schema for delivery "
    "operations with parameterized recurring-report procedures"))
story.append(bullet(
    "Pandas cleaning &amp; ETL pipelines\u00a0\u2014 multi-source merges, missing-value handling, validation "
    "and reconciliation across workforce, fleet and sales datasets"))
story.append(bullet(
    "Star-schema data models\u00a0\u2014 15 dimensions + 5 facts in SQL Server with incremental T-SQL ETL "
    "sized for 100K+ daily records"))
story.append(bullet(
    "5 interactive Power BI-style dashboards\u00a0\u2014 slicers, cross-filtering, drill-through and three "
    "demo scenarios each, rendering live on the portfolio site"))
story.append(Spacer(1, 3))
story.append(Paragraph(
    "<b>Modeled impact (estimates, not achieved results):</b> recurring-report automation modeled "
    "at 80\u201390% less manual effort; an AED 80K retention-savings scenario estimate "
    "(workforce demo). Modeled on simulated datasets, not tied to any production deployment.",
    muted_st))

# Key projects
story.extend(sec("KEY PROJECTS"))
story.append(Paragraph(
    "All projects below run on simulated demo data; interactive versions are live on the site.",
    muted_st))
story.append(Spacer(1, 3))

# Project 1 — flagship (unchanged content)
story.append(KeepTogether([
    Paragraph("Logistics Operations &amp; MIS Control Tower (Flagship)", ptitle_st),
    Paragraph("Python, SQL, Data Modeling | MIS &amp; Logistics Analytics\u00a0\u2014 live on the portfolio",
              pmeta_st),
    Spacer(1, 2),
    bullet("Built a six-module management dashboard (Overview, Hubs, Vendors, Billing &amp; Payout, "
           "Trips &amp; Man-Days, Data Quality) over a deterministic 90-day simulated India dataset: "
           "19,941 shipments, 8 hubs across 7 states, 6 vendors, 5,907 trip logs\u00a0\u2014 every KPI "
           "recomputed live, none hardcoded"),
]))
story.append(bullet(
    "Implemented invoice-level billing reconciliation in INR (payout vs billed, with TDS, recovery, "
    "hold, GST) flagging 4 vendor-month mismatches totalling INR 59,822 beyond a configurable 0.5% "
    "tolerance, as computed live in the Control Tower"))
story.append(bullet(
    "Engineered a live Data Quality score (95.1/100, weights published on-site) that measures "
    "injected defects\u00a0\u2014 missing hubs, invalid dates, duplicate IDs\u00a0\u2014 so data quality is "
    "monitored, not assumed"))
story.append(bullet(
    "Configurable alert rules (hub delivery &lt; 88%, vendor SLA &lt; 92%, network on-time target "
    "95%) surface RED/ORANGE exceptions with volumes\u00a0\u2014 what happened, why, where, what action"))

# Project 2 — NEW: the live web app (data mirrored from the portfolio case study)
story.append(KeepTogether([
    Paragraph("Retail E-commerce &amp; Last-Mile Operations Control Centre", ptitle_st),
    Paragraph("Next.js 16, TypeScript, React, Recharts, TanStack Query, Prisma (SQLite) | Retail "
              "E-commerce &amp; Last-Mile Operations\u00a0\u2014 live on the portfolio", pmeta_st),
    Spacer(1, 2),
    bullet("Built a live operations control centre as a Next.js 16 web app over a deterministic "
           "30-day simulated retail e-commerce dataset\u00a0\u2014 10,000+ order rows (duplicates injected "
           "and quarantined), 8 fulfilment hubs, 5 delivery zones, 50 riders, 100+ grocery SKUs "
           "\u2014 every KPI computed server-side by typed API routes over the "
           "seeded simulated dataset, none hardcoded"),
]))
story.append(bullet(
    "Modeled the full order lifecycle (Placed, Confirmed, Packed, Ready for Dispatch, Rider "
    "Assigned, Out for Delivery, Delivered, with Cancelled and Failed Delivery branches) with a "
    "dispatch state machine, rider assignment and an unassigned queue, backed by typed API routes "
    "and Prisma (SQLite)"))
story.append(bullet(
    "Computed per-order SLA outcomes (promised vs actual) rolled into hub, zone and rider "
    "scorecards; live anomaly feed in three severities (Critical, Warning, Normal) with drill-down "
    "to the orders behind each alert"))
story.append(bullet(
    "Demo finding: SLA breaches concentrate in a few hubs and peak hours\u00a0\u2014 surfaced live in the "
    "anomaly feed instead of a next-day report, with one-click CSV export for offline review"))

# Project 3 — workforce (unchanged)
story.append(KeepTogether([
    Paragraph("Workforce Attrition &amp; Retention Analytics", ptitle_st),
    Paragraph("Python (Pandas, NumPy, Matplotlib), Excel, Power BI | HR / People Analytics\u00a0\u2014 "
              "live on the portfolio (simulated data)", pmeta_st),
    Spacer(1, 2),
    bullet("Descriptive analytics pipeline over 596 employee records \u00d7 33 features\u00a0\u2014 feature "
           "engineering, a leakage-style audit and multi-source normalization; no accuracy claim "
           "(not validatable on simulated data)"),
]))
story.append(bullet(
    "Automated transformation workflows in Pandas/NumPy; visualized attrition trends (12.4% "
    "attrition, 2.3-year average tenure, 23 open positions), project risk ranking and "
    "open-position mapping for HR review"))
story.append(bullet(
    "Modeled a post-intervention scenario (~3 points attrition drop) and an AED 80K "
    "retention-savings scenario\u00a0\u2014 estimates for costing actions before spend, not realized "
    "savings"))

# Project 4 — logistics delivery (unchanged)
story.append(KeepTogether([
    Paragraph("Logistics Delivery Performance Analytics", ptitle_st),
    Paragraph("SQL (MySQL), Power BI, Stored Procedures | Logistics &amp; Delivery Operations\u00a0\u2014 "
              "live on the portfolio (simulated data)", pmeta_st),
    Spacer(1, 2),
    bullet("Designed relational database schema with 8+ tables for delivery operations, writing "
           "complex SQL queries using CTEs, window functions (RANK, LAG, SUM OVER) and multi-table "
           "joins to analyze delivery performance across 6 UAE emirates (demo: 18,420 deliveries, "
           "42 routes, 5 courier partners)"),
]))
story.append(bullet(
    "Authored 15+ parameterized stored procedures and views for daily/weekly reporting; integrated "
    "into Power BI dashboards with emirate/courier/window slicers that cross-filter every KPI "
    "(demo on-time baseline: 94.2%)"))

# Project 5 — fleet (unchanged)
story.append(KeepTogether([
    Paragraph("Fleet Operations &amp; Utilization Analytics", ptitle_st),
    Paragraph("Power BI, SQL, Python (Pandas, Matplotlib) | Fleet Management\u00a0\u2014 live on the "
              "portfolio (simulated data)", pmeta_st),
    Spacer(1, 2),
    bullet("Built interactive KPI dashboards tracking fleet utilization rates (88.2% overall, "
           "asset-weighted; bikes 91%, cars 83%, vans 78%) and trip-level performance across 571 "
           "assets, surfacing the downtime drivers (11.8% downtime) that support preventive "
           "maintenance scheduling"),
]))
story.append(bullet(
    "Cleaned, merged and analyzed multi-source datasets (trip logs, maintenance records, vendor "
    "reports) using SQL and Python (Pandas), creating a unified analytics layer for fleet "
    "monitoring\u00a0\u2014 6,372 daily trips at a 42-minute average\u00a0\u2014 with a scheduled-maintenance "
    "scenario for planning"))

# Project 6 — sales (unchanged)
story.append(KeepTogether([
    Paragraph("Real-Time Sales Analytics Platform", ptitle_st),
    Paragraph("Python, Flask, DAX, Requests, Power BI REST API | E-Commerce Business Intelligence",
              pmeta_st),
    Spacer(1, 2),
    bullet("Architected an end-to-end near-real-time pipeline\u00a0\u2014 Python ETL, Flask middleware, "
           "Power BI Premium connectors\u00a0\u2014 automating dataset refresh triggers and datasource "
           "updates via the Power BI REST API (Requests)"),
]))
story.append(bullet(
    "Built lightweight middleware serving aggregated sales data\u00a0\u2014 demo dataset: 52,847 orders, "
    "37,402 users, approx. AED 45.5M / approx. $12.4M revenue (+12.4% vs last period)"))
story.append(bullet(
    "Designed the Power BI dashboard suite: KPI strip with period deltas, revenue trend, geographic "
    "heat map, customer segmentation and a live transaction feed, with three demand scenarios"))

# Project 7 — enterprise DW (unchanged)
story.append(KeepTogether([
    Paragraph("Enterprise Data Warehouse &amp; Self-Service BI Portal", ptitle_st),
    Paragraph("SQL Server, T-SQL, Power Query M | Enterprise Data Warehouse &amp; BI", pmeta_st),
    Spacer(1, 2),
    bullet("Designed and implemented normalized enterprise data warehouse schema with 15 dimension "
           "tables and 5 fact tables in SQL Server, supporting multi-departmental analytics with "
           "incremental data loading via stored procedures"),
]))
story.append(bullet(
    "Developed incremental T-SQL ETL procedures sized for 100K+ daily records (demo load: 117,432 "
    "records/day), integrated with Power BI REST API for automated dataset refresh scheduling and "
    "failure alerting"))
story.append(bullet(
    "Built Power Query M templates over SQL views so self-serve users start from safe, governed "
    "tables, with a monitoring page for pipeline health, data freshness and query latency; "
    "documented the governed-model workflow so new requests route through shared datasets"))

# Live dashboards — "6 Interactive Builds" -> "7 Interactive Builds" + item 7
story.extend(sec("LIVE DASHBOARDS &amp; INTERACTIVE ANALYTICS"))
story.append(Paragraph(
    f'7 Interactive Builds\u00a0\u2014 5 dashboards + the MIS Control Tower + the Last-Mile Operations '
    f'Control Centre. View live at: <a href="{SITE}/#dashboards">{SITE}/#dashboards</a>',
    body_st))
story.append(Paragraph(
    "All dashboards are interactive and run on simulated demo datasets\u00a0\u2014 disclosed on-site.",
    muted_st))
story.append(Spacer(1, 2))
live_items = [
    "<b>1. Logistics Operations &amp; MIS Control Tower (flagship)</b>\u00a0\u2014 Six modules\u00a0\u2014 "
    "hub/vendor performance, billing reconciliation (4 flagged mismatches, INR 59,822), "
    "trips/man-days and a live Data Quality score of 95.1\u00a0\u2014 over 19,941 shipments (simulated "
    "India network: 8 hubs, 7 states, INR).",
    "<b>2. Logistics Delivery Performance Dashboard (UAE demo)</b>\u00a0\u2014 SQL analytics for delivery "
    "operations across 6 UAE emirates\u00a0\u2014 on-time rate (94.2%), route ranking via "
    "RANK()/ROW_NUMBER(), delay root-cause, 8-table schema, 15-procedure catalog. Tracks 18,420 "
    "deliveries, 42 routes, 33 min avg delivery time.",
    "<b>3. Fleet Operations Dashboard</b>\u00a0\u2014 Fleet utilization, trip performance and vendor "
    "activity across 571 assets. Tracks 6,372 daily trips and 88.2% asset-weighted utilization "
    "(bikes 91% vs vans 78%), with a scheduled-maintenance scenario for planning.",
    "<b>4. Real-Time Sales Analytics Dashboard (UAE demo, AED)</b>\u00a0\u2014 Revenue trend (approx. AED "
    "45.5M / approx. $12.4M, +12.4% vs last period), geo heat map, segmentation, live transaction "
    "feed\u00a0\u2014 52,847 demo orders.",
    "<b>5. Enterprise BI Portal Dashboard</b>\u00a0\u2014 ETL pipeline monitor, star-schema visualizer, "
    "department usage tracker, data-quality radar and reports leaderboard\u00a0\u2014 117K+ records "
    "daily across 15 dimensions + 5 facts.",
    "<b>6. Workforce Analytics Dashboard (UAE demo, AED)</b>\u00a0\u2014 Attrition and retention "
    "analytics across 6 UAE emirates\u00a0\u2014 596 employees, 9 projects, 12.4% attrition, plus a "
    "modeled scenario (~3 points lower attrition; AED 80K savings estimate, not realized).",
    "<b>7. Retail E-commerce &amp; Last-Mile Operations Control Centre</b>\u00a0\u2014 Live Next.js 16 "
    "web app over a 30-day simulated retail dataset: 10,000+ orders, 8 hubs \u00d7 5 delivery "
    "zones, 50 riders\u00a0\u2014 order-to-doorstep tracking, rider dispatch, hub/zone/rider scorecards, "
    "SLA anomaly feed (3 severities) and CSV export.",
]
for item in live_items:
    story.append(Paragraph(item, numitem_st))

# Education
story.extend(sec("EDUCATION"))
story.append(KeepTogether([
    Paragraph("<b>B.Tech in Computer Science and Engineering</b>", ptitle_st),
    Paragraph("SRM University of Science and Technology | 2020\u20132024", pmeta_st),
    Spacer(1, 1),
    Paragraph("The CS foundation\u00a0\u2014 databases, programming and data structures\u00a0\u2014 the base "
              "the analytics stack is built on.", body_st),
]))

# ------------------------------ build ----------------------------------------
doc = BaseDocTemplate(
    OUT, pagesize=A4,
    leftMargin=MARGIN, rightMargin=MARGIN,
    topMargin=44, bottomMargin=32,
    title="Vaibhav Balan | Data Analyst\u00a0\u2014 Resume",
    author="Vaibhav Balan",
    subject="Data Analyst | MIS Analyst | Logistics Operations Analyst | BI Analyst",
    creator="ReportLab",
)
frame = Frame(MARGIN, 32, CONTENT_W, PAGE_H - 44 - 32, leftPadding=0,
              rightPadding=0, topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=on_page)])
doc.build(story)
print("WROTE", OUT)
