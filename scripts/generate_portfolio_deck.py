"""
Regenerates public/pdf/portfolio.pdf — the portfolio overview deck.

Keeps the original deck's structure (cover / profile / projects / live
dashboards / analytics practice / education) and brings every claim in sync
with the live site (https://z190eau9y8h1-d.space-z.ai):

  - Title matches the site: "Data Analyst | MIS Analyst | Logistics
    Operations Analyst" (the old deck's other title is gone)
  - SEVEN end-to-end builds: the five dashboards + the six-module MIS
    Control Tower (flagship) + the live Last-Mile Operations Control Centre
  - Modeled impact uses the AED 80K retention-savings scenario estimate
    (no route-capacity figure exists anywhere in the repo)
  - The Dubai + Evening slice is described accurately: it is the largest
    single delay slice (1,628 deliveries) — the delayed total is 748
  - Title / Author document metadata set

Design tokens replicate the resume's system (A4, Helvetica, ink/muted/accent).
All text uses WinAnsi-safe glyphs.

Run: python3 scripts/generate_portfolio_deck.py
"""
import os

from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (
    BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, HRFlowable,
    KeepTogether, Image as RLImage, PageBreak, Table, TableStyle,
)
from reportlab.pdfbase.pdfmetrics import stringWidth

OUT = "public/pdf/portfolio.pdf"

# Centralized identity — loaded from src/lib/site-facts.json (single source
# of truth shared with the website, resume generator and consistency gate).
import json
with open("src/lib/site-facts.json", encoding="utf-8") as _f:
    _FACTS = json.load(_f)
SITE = _FACTS["site"]["url"]
FOOTER_TITLE = _FACTS["site"]["title"]
CONTACT_EMAIL = _FACTS["site"]["email"]
CONTACT_PHONE = _FACTS["site"]["phone"]

INK = HexColor("#0A0A0A")
MUTED = HexColor("#4B5563")
ACCENT = HexColor("#EF4444")
FOOT = HexColor("#9CA3AF")

PAGE_W, PAGE_H = A4
MARGIN = 46
CONTENT_W = PAGE_W - 2 * MARGIN

# ------------------------------- styles -------------------------------------
h1_st = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=22, leading=26,
                       textColor=INK, alignment=TA_CENTER, spaceAfter=4)
kicker_st = ParagraphStyle("kicker", fontName="Helvetica-Bold", fontSize=9,
                           leading=12, textColor=FOOT, alignment=TA_CENTER,
                           spaceAfter=6)
title_st = ParagraphStyle("title", fontName="Helvetica", fontSize=11.5,
                          leading=15, textColor=ACCENT, alignment=TA_CENTER,
                          spaceAfter=3)
contact_st = ParagraphStyle("contact", fontName="Helvetica", fontSize=9,
                            leading=12, textColor=ACCENT, alignment=TA_CENTER,
                            spaceAfter=10)
body_st = ParagraphStyle("body", fontName="Helvetica", fontSize=9.5,
                         leading=13.5, textColor=INK, spaceAfter=6)
muted_st = ParagraphStyle("muted", fontName="Helvetica", fontSize=9,
                          leading=12.5, textColor=MUTED, spaceAfter=6)
sec_st = ParagraphStyle("sec", fontName="Helvetica-Bold", fontSize=12,
                        leading=15, textColor=ACCENT, spaceBefore=6, spaceAfter=2)
ptitle_st = ParagraphStyle("ptitle", fontName="Helvetica-Bold", fontSize=10.5,
                           leading=13.5, textColor=INK, spaceBefore=8, spaceAfter=1)
pmeta_st = ParagraphStyle("pmeta", fontName="Helvetica", fontSize=9,
                          leading=12, textColor=MUTED, spaceAfter=3)
bullet_st = ParagraphStyle("bullet", fontName="Helvetica", fontSize=9.3,
                           leading=12.6, textColor=INK, leftIndent=10,
                           bulletIndent=0, spaceBefore=1, spaceAfter=1)
caption_st = ParagraphStyle("caption", fontName="Helvetica", fontSize=8.5,
                            leading=11.5, textColor=MUTED, alignment=TA_CENTER,
                            spaceBefore=3, spaceAfter=8)
stat_num_st = ParagraphStyle("statnum", fontName="Helvetica-Bold", fontSize=17,
                             leading=20, textColor=INK, alignment=TA_CENTER)
stat_lbl_st = ParagraphStyle("statlbl", fontName="Helvetica", fontSize=8.3,
                             leading=10.5, textColor=MUTED, alignment=TA_CENTER)


def sec(title):
    return [Paragraph(title, sec_st),
            HRFlowable(width="100%", thickness=0.8, color=ACCENT,
                       spaceBefore=0, spaceAfter=4)]


def bullet(text):
    return Paragraph(text, bullet_st, bulletText="\u2022")


def stat(num, label):
    return [Paragraph(num, stat_num_st), Paragraph(label, stat_lbl_st)]


# ------------------------------ footer --------------------------------------
FOOTER_LEFT = f"Vaibhav Balan \u00b7 Portfolio Overview \u00b7 {FOOTER_TITLE}   "


def on_page(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8.5)
    canvas.setFillColor(FOOT)
    label = FOOTER_LEFT + SITE + " \u00b7 Page " + str(doc.page)
    canvas.drawString(MARGIN, 21.5, label)
    url_x = MARGIN + stringWidth(FOOTER_LEFT, "Helvetica", 8.5)
    url_w = stringWidth(SITE, "Helvetica", 8.5)
    canvas.linkURL(SITE, (url_x, 19, url_x + url_w, 31), relative=0)
    canvas.restoreState()


def screenshot(path, width=440):
    if not os.path.exists(path):
        return Spacer(1, 6)
    img = ImageReader(path)
    iw, ih = img.getSize()
    h = width * ih / iw
    return RLImage(path, width=width, height=h)


story = []

# ============================ PAGE 1 — COVER =================================
story.append(Paragraph("PORTFOLIO OVERVIEW", kicker_st))
story.append(Paragraph("VAIBHAV BALAN", h1_st))
story.append(Paragraph(FOOTER_TITLE, title_st))
story.append(Paragraph(
    f'{CONTACT_EMAIL} | {CONTACT_PHONE} | '
    f'<a href="{SITE}">{SITE}</a>',
    contact_st))
story.append(HRFlowable(width="100%", thickness=0.8, color=ACCENT, spaceAfter=8))

story.append(Paragraph(
    "Data Analyst and MIS professional with SQL + Python + Power BI + ETL + Logistics Analytics "
    "experience, demonstrated through <b>seven end-to-end builds and live interactive dashboards</b> "
    "\u2014 raw data to business decisions, every step documented and every dataset clearly labeled "
    "as simulated demo data.",
    body_st))

story.extend(sec("THE WORK AT A GLANCE"))
stats = [
    [stat("19,941", "shipments in the MIS Control Tower"), stat("10,000+", "orders in the Last-Mile Control Centre"),
     stat("596", "employees analyzed"), stat("571", "fleet assets tracked")],
    [stat("52K+", "orders processed"), stat("117K+", "warehouse records / day"),
     stat("18,420", "deliveries analyzed"), stat("42", "delivery routes analyzed")],
]
tbl = Table(stats, colWidths=[CONTENT_W / 4.0] * 4)
tbl.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 6),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ("LEFTPADDING", (0, 0), (-1, -1), 4),
    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
]))
story.append(tbl)
story.append(Spacer(1, 4))
story.append(Paragraph(
    "About the data: every project and dashboard on this deck runs on simulated demo datasets, "
    "disclosed on the portfolio. Estimated figures are labeled as estimates \u2014 modeled scenarios, "
    "not realized results.",
    muted_st))

story.extend(sec("WHAT'S INSIDE"))
story.append(bullet(
    "<b>Seven end-to-end analytics builds</b> \u2014 logistics delivery SQL, workforce attrition, "
    "fleet operations, near real-time sales, enterprise BI, the six-module <b>MIS Control Tower</b> "
    "(flagship) and the live <b>Last-Mile Operations Control Centre</b>"))
story.append(bullet(
    "<b>Seven live interactive surfaces</b> \u2014 five dashboards with working slicers, "
    "cross-filtering and business scenarios, plus two live web control centres"))
story.append(bullet(
    "The analytics practice behind them: data-quality checks, ETL discipline and honest impact framing"))

story.append(PageBreak())

# ============================ PAGE 2 — PROFILE ===============================
story.extend(sec("PROFILE"))
story.append(Paragraph(
    "Early-career Data Analyst focused on turning raw operational data into decisions. Takes messy "
    "business data \u2014 exports, spreadsheets, database tables \u2014 and carries it through the full "
    "workflow: cleaning, transformation, modeling, analysis and dashboards that make the findings "
    "impossible to ignore.",
    body_st))
story.append(Paragraph(
    "The projects concentrate on logistics, fleet and workforce analytics \u2014 delivery performance, "
    "SLA monitoring, route and vendor analysis, fleet utilization and attrition analytics \u2014 with SQL "
    "as the analytical backbone, Python for cleaning and automation, and Power BI for answer-first "
    "dashboards. The two newest builds are live web applications: a six-module MIS Control Tower "
    "computed in the browser and a Last-Mile Operations Control Centre served by typed Next.js API "
    "routes over a seeded simulated dataset.",
    body_st))
story.append(Paragraph(
    "Workflow: Excel / CSV \u00b7 SQL \u00b7 REST API \u2014 Cleaning &amp; Validation \u2014 ETL \u2014 "
    "Star-Schema Data Model \u2014 Power BI \u2014 Dashboards \u2014 Business Decisions",
    muted_st))

story.extend(sec("CORE SKILLS"))
skills = [
    ("SQL", "MySQL &amp; SQL Server \u00b7 JOINs \u00b7 CTEs \u00b7 Window Functions (ROW_NUMBER, RANK, "
            "LAG, SUM OVER) \u00b7 GROUP BY + HAVING \u00b7 Stored Procedures \u00b7 Views \u00b7 "
            "Aggregations \u00b7 Data Validation"),
    ("Python", "Pandas \u00b7 NumPy \u00b7 Data Cleaning \u00b7 Missing-Value Handling \u00b7 Feature "
               "Engineering \u00b7 GroupBy \u00b7 Multi-Source Merges \u00b7 EDA \u00b7 Matplotlib \u00b7 "
               "CSV/Excel Processing \u00b7 API Automation (Requests)"),
    ("Power BI", "Power Query \u00b7 Star-Schema Data Modeling \u00b7 DAX Measures (CALCULATE, Time "
                 "Intelligence) \u00b7 KPI Dashboards \u00b7 Slicers &amp; Cross-Filtering \u00b7 "
                 "Drill-through \u00b7 Scenario Analysis \u00b7 REST API Refresh"),
    ("Excel", "XLOOKUP \u00b7 INDEX/MATCH \u00b7 SUMIFS/COUNTIFS \u00b7 PivotTables \u00b7 Power Query "
              "\u00b7 Validation &amp; Reconciliation \u00b7 Reporting"),
    ("Web apps", "Next.js 16 \u00b7 TypeScript \u00b7 React \u00b7 Recharts \u00b7 TanStack Query \u00b7 "
                 "Prisma (SQLite) \u00b7 typed API routes"),
    ("Analytics", "ETL \u00b7 KPI Analysis \u00b7 Trend &amp; Root-Cause Analysis \u00b7 Data "
                  "Visualization \u00b7 Logistics Analytics \u00b7 Delivery Performance \u00b7 Vendor "
                  "Performance \u00b7 Fleet Utilization \u00b7 Workforce/Attrition Analysis"),
]
for name, detail in skills:
    story.append(Paragraph(f"<b>{name}:</b> {detail}", body_st))
story.append(Paragraph(
    "Skills are listed only where the projects demonstrate them \u2014 no self-scored ratings.",
    muted_st))

story.append(PageBreak())

# ======================= PAGES 3-4 — END-TO-END PROJECTS =====================
story.extend(sec("END-TO-END PROJECTS \u2014 ANALYTICS BUILDS ON SIMULATED DEMO DATA"))

projects = [
    {
        "title": "Logistics Operations &amp; MIS Control Tower (Flagship)",
        "meta": "MIS &amp; Logistics Analytics | Python, SQL, Data Modeling \u2014 interactive on the portfolio",
        "bullets": [
            "<b>Business problem:</b> hub performance, vendor SLA and invoice-level billing lived in "
            "separate manual extracts \u2014 leadership had no single control tower over the network.",
            "<b>Built:</b> a six-module management dashboard (Overview, Hubs, Vendors, Billing &amp; "
            "Payout, Trips &amp; Man-Days, Data Quality) computed live in the browser over a "
            "deterministic 90-day simulated India logistics dataset.",
            "<b>Result (demo data):</b> 19,941 shipments, 8 hubs across 7 states, 6 vendors, INR "
            "billing; invoice-level reconciliation flagging 4 vendor-month mismatches totalling INR "
            "59,822 beyond a 0.5% tolerance; a live Data Quality score of 95.1/100 with published "
            "weights; configurable alert rules surfacing RED/ORANGE exceptions with volumes.",
            "<b>Demonstrates:</b> MIS consolidation, reconciliation logic, data-quality instrumentation "
            "and exception-first reporting.",
        ],
    },
    {
        "title": "Retail E-commerce &amp; Last-Mile Operations Control Centre",
        "meta": "Retail E-commerce &amp; Last-Mile Operations | Next.js 16, TypeScript, React, Prisma "
                "(SQLite) \u2014 live web app on the portfolio",
        "bullets": [
            "<b>Business problem:</b> order-to-doorstep operations, rider dispatch and SLA exceptions "
            "usually surface in next-day reports \u2014 not while the order is still in flight.",
            "<b>Built:</b> a live operations control centre over a deterministic 30-day simulated retail "
            "dataset (10,000+ order rows with duplicates injected and quarantined, 8 fulfilment hubs, "
            "5 delivery zones, 50 riders); every KPI computed server-side by typed API routes over the "
            "seeded simulated dataset and visualised in the browser; a dispatch state machine with "
            "rider assignment and a persisted operator-action log.",
            "<b>Result (demo data):</b> the full 9-status order lifecycle tracked order-to-doorstep, "
            "hub / zone / rider scorecards with per-order SLA outcomes, a live anomaly feed in three "
            "severities with drill-down, and one-click CSV export for offline review.",
            "<b>Demonstrates:</b> full-stack analytics engineering \u2014 schema design, API computation, "
            "ops UX and honest simulated-data labeling.",
        ],
    },
    {
        "title": "Logistics Delivery Performance Analytics",
        "meta": "Logistics &amp; Delivery Operations | SQL (MySQL), Stored Procedures, Power Query, "
                "Power BI, DAX",
        "bullets": [
            "<b>Business problem:</b> leadership could not see which emirates, routes and delivery "
            "windows drive delays without asking an analyst for a manual extract.",
            "<b>Built:</b> an 8+ table normalized MySQL schema with 15+ parameterized stored procedures "
            "and views so recurring reports run as versioned operations; CTE and window-function SQL "
            "(ROW_NUMBER, RANK, LAG, SUM OVER) for route ranking, period comparison and running totals; "
            "Power Query cleaning and typed loads into a star schema.",
            "<b>Result (demo data):</b> 18,420 deliveries across 6 UAE emirates and 42 routes \u2014 "
            "94.2% on-time baseline dipping to 88.5% at peak; the Dubai + Evening window is the single "
            "largest delay slice (1,628 deliveries); 748 delayed / 313 failed deliveries concentrate on "
            "specific routes and courier partners \u2014 the basis for courier-contract reviews and "
            "delivery-window planning.",
            "<b>Demonstrates:</b> schema design, stored procedures, CTE/window-function SQL and a fully "
            "cross-filtered operational dashboard.",
        ],
    },
    {
        "title": "Workforce Attrition &amp; Retention Analytics",
        "meta": "HR / People Analytics | Python (Pandas, NumPy), Excel, Power Query, Power BI, DAX",
        "bullets": [
            "<b>Business problem:</b> attrition was steady and unexplained \u2014 records from three HR "
            "systems disagreed on designations, project codes and tenure, so retention decisions went "
            "untested.",
            "<b>Built:</b> cleaned and normalized 596 employee records (9 projects, 6 UAE emirates) into "
            "one 33-attribute analysis table; engineered tenure bands, compensation context and shift "
            "patterns; ran a leakage-style audit that dropped fields only knowable after an exit was "
            "already decided.",
            "<b>Result (demo data):</b> attrition 12.4% with 2.3-year average tenure and 23 open "
            "positions mapped to specific projects; a post-intervention scenario models attrition "
            "~3 points lower with an AED 80K retention-savings scenario estimate. The scope is "
            "deliberately descriptive \u2014 no unverified model-accuracy figure is claimed.",
            "<b>Demonstrates:</b> messy multi-source HR data cleaning, careful feature choices and "
            "scenario-based retention analytics.",
        ],
    },
    {
        "title": "Fleet Operations &amp; Utilization Analytics",
        "meta": "Fleet &amp; Maintenance Analytics | SQL, Python (Pandas), Power Query, Power BI",
        "bullets": [
            "<b>Business problem:</b> 571 assets (395 bikes, 140 cars, 36 vans) running on reactive "
            "maintenance and gut-feel utilization \u2014 no single truthful trip-level picture.",
            "<b>Built:</b> merged trip logs, maintenance records and vendor reports in Pandas "
            "(different identifiers, granularities and quality levels); SQL analytical layer for "
            "utilization, downtime and trip volume; Power BI pages split into an operations view and a "
            "planning view, with vehicle-type and shift slicers plus a scheduled-maintenance scenario.",
            "<b>Result (demo data):</b> 88.2% asset-weighted utilization (bikes hottest at 91%), 6,372 daily trips at a "
            "42-minute average, 11.8% downtime (its complement); the scenario shows downtime jumping +80% without ",
            "preventive service \u2014 the planning argument for scheduled maintenance and fleet "
            "rebalancing.",
            "<b>Demonstrates:</b> multi-source data cleaning in Pandas, utilization analytics and "
            "dashboard design for operational decision-making.",
        ],
    },
    {
        "title": "Sales Analytics Platform (Near Real-Time)",
        "meta": "E-Commerce Business Intelligence | Python, Flask, Power BI REST API, DAX, Requests",
        "bullets": [
            "<b>Business problem:</b> scheduled refresh was too slow and dataset management manual and "
            "error-prone \u2014 revenue visibility needed to be near real-time.",
            "<b>Built:</b> an end-to-end pipeline \u2014 Python ETL, Flask middleware, Power BI Premium "
            "connectors \u2014 with dataset refresh triggers and datasource updates automated from "
            "Python via the Power BI REST API.",
            "<b>Result (demo data):</b> approx. $12.4M revenue (+12.4% vs last period), 52,847 orders, "
            "4.82% conversion and a 1.9% refund watchlist KPI; answer-first dashboard layout (KPI strip, "
            "YoY trend, geographic heat map, customer segmentation, live transaction feed) with three "
            "demand scenarios so visuals demonstrably respond to business conditions.",
            "<b>Demonstrates:</b> Python ETL engineering, REST automation of Power BI and answer-first "
            "dashboard layout.",
        ],
    },
    {
        "title": "Enterprise Data Warehouse &amp; Self-Service BI",
        "meta": "Enterprise Data Platform | SQL Server, T-SQL, Incremental ETL, Power Query M, "
                "Power BI REST API",
        "bullets": [
            "<b>Business problem:</b> every analytics request funneled through hand-built queries \u2014 "
            "two meetings could start from two different numbers.",
            "<b>Built:</b> a 15-dimension + 5-fact star schema in SQL Server with incremental T-SQL ETL "
            "procedures sized for 100K+ daily records; Power Query M templates over SQL views so "
            "self-serve users start from governed tables; refresh scheduling and failure alerting via "
            "the Power BI REST API.",
            "<b>Result (demo data):</b> 117,432 records/day at a 240ms average query time and 2.4-minute "
            "freshness; pipeline health (successful / running / failed) monitored in the open on the "
            "dashboard \u2014 the structural fix for report backlogs and inconsistent meeting numbers.",
            "<b>Demonstrates:</b> dimensional modeling, incremental T-SQL ETL and governed self-serve "
            "enablement.",
        ],
    },
]

for p in projects:
    story.append(KeepTogether([
        Paragraph(p["title"], ptitle_st),
        Paragraph(p["meta"], pmeta_st),
    ]))
    for b in p["bullets"]:
        story.append(bullet(b))

story.append(PageBreak())

# ==================== LIVE DASHBOARDS — screenshots ==========================
story.extend(sec("LIVE DASHBOARDS &amp; CONTROL CENTRES \u2014 INTERACTIVE, VIEW ONLINE"))
story.append(Paragraph(
    f'Five interactive dashboards plus the MIS Control Tower run live at '
    f'<a href="{SITE}/#dashboards">{SITE}/#dashboards</a>, and the Last-Mile Operations Control '
    f'Centre runs at <a href="{SITE}/dashboard/lastmile">{SITE}/dashboard/lastmile</a> \u2014 '
    "emirate, courier, window, vehicle-type, project and scenario slicers genuinely cross-filter "
    "every KPI. All dashboards run on simulated demo datasets, disclosed on-site. Previews below; "
    "the live versions respond to every slicer.",
    body_st))
story.append(Spacer(1, 4))

shots = [
    ("public/screenshots/sales.png",
     "Real-Time Sales Analytics \u2014 revenue trend, geographic heat map, customer segmentation and a "
     "live transaction feed, with three demand scenarios."),
    ("public/screenshots/bi.png",
     "Enterprise BI Portal \u2014 ETL pipeline-status monitor, star-schema visualizer, data-quality "
     "radar and popular-reports leaderboard."),
    ("public/screenshots/workforce.png",
     "Workforce Analytics \u2014 attrition trend, project distribution and a retention scenario view "
     "(596 employees, 9 projects, 6 emirates)."),
    ("public/screenshots/fleet.png",
     "Fleet Operations \u2014 real-time utilization, trip performance and vendor activity (571 assets, "
     "6,372 daily trips, 88.2% asset-weighted utilization)."),
    ("public/screenshots/logistics.png",
     "Logistics Delivery Performance \u2014 on-time rate, route ranking via window functions and delay "
     "root-cause (18,420 deliveries across 42 routes)."),
    ("public/screenshots/lastmile.png",
     "Retail E-commerce &amp; Last-Mile Operations Control Centre \u2014 live Next.js web app: order "
     "explorer, dispatch board, hub / rider scorecards, SLA alerts and CSV export."),
]
for path, caption in shots:
    story.append(screenshot(path, width=430))
    story.append(Paragraph(caption, caption_st))

story.append(PageBreak())

# ======================= ANALYTICS PRACTICE + EDUCATION ======================
story.extend(sec("ANALYTICS PRACTICE"))
story.append(bullet(
    "<b>Data quality before every analysis:</b> missing-value handling, duplicate checks on business "
    "keys, data-type validation, outlier and business-rule checks, date consistency, referential "
    "integrity and KPI reconciliation against source extracts."))
story.append(bullet(
    "<b>Impact framing \u2014 estimates, not realized results:</b> recurring-report automation is "
    "modeled at 80\u201390% less manual effort, and AED 80K is a retention-savings scenario estimate "
    "from the workforce demo. Estimates are never presented as achieved savings."))

story.extend(sec("EDUCATION"))
story.append(KeepTogether([
    Paragraph("<b>B.Tech in Computer Science and Engineering</b>", ptitle_st),
    Paragraph("SRM University of Science and Technology | 2020\u20132024", pmeta_st),
    Paragraph(
        "The CS foundation \u2014 databases, programming and data structures \u2014 the base the "
        "analytics stack is built on.", body_st),
]))
story.append(Spacer(1, 10))
story.append(Paragraph(
    f'Explore the interactive portfolio \u2014 live dashboards, case-study deep dives, '
    f'SQL/Python/DAX showcases and the data-quality checklist: '
    f'<a href="{SITE}/#dashboards">{SITE}/#dashboards</a>',
    body_st))

# ------------------------------- build ---------------------------------------
doc = BaseDocTemplate(
    OUT, pagesize=A4,
    leftMargin=MARGIN, rightMargin=MARGIN,
    topMargin=44, bottomMargin=34,
    title=f"Vaibhav Balan \u2014 Portfolio | {FOOTER_TITLE}",
    author="Vaibhav Balan",
    subject="Portfolio overview deck: seven end-to-end analytics builds on clearly labeled simulated demo data",
    creator="ReportLab",
)
frame = Frame(MARGIN, 34, CONTENT_W, PAGE_H - 44 - 34, leftPadding=0,
              rightPadding=0, topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=on_page)])
doc.build(story)
print("WROTE", OUT)
