"""
Regenerate the Data Analyst Interview Handbook PDF.

Source of body content: scripts/handbook-content.json (parsed from the
14-11-2026 sample via scripts/extract_handbook_content.py).

Updates applied on top of the sample:
  * 7 portfolio builds (cover, readiness drill answer, contents, project
    numbering PROJECT n OF 7)
  * new Project 7 walkthrough: Retail E-commerce & Last-Mile Operations
    Control Centre (figures from src/lib/site-facts.json)
  * canonical portfolio URL https://z190eau9y8h1-d.space-z.ai (verified
    live during the 19 November 2026 review)
  * handbook revision date 19 November 2026 (hiring-lead snapshot kept
    at its original 14 November 2026 search date)
  * dashboard preview images re-captured from the live site

Usage:
  python3 scripts/generate_interview_handbook.py \
      "download/Vaibhav_Balan_Data_Analyst_Interview_Handbook 19-11-2026.pdf"
"""

import json
import os
import sys

from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    Image,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CONTENT = os.path.join(HERE, "handbook-content.json")
SHOTS = os.path.join(ROOT, "tool-results", "handbook-shots")

# Canonical URL is loaded from the central facts file (single source of
# truth shared with the site, resume/deck generators and the consistency
# gate) so a domain change cannot leave the handbook stale.
import json as _json
with open(os.path.join(ROOT, "src", "lib", "site-facts.json"), encoding="utf-8") as _f:
    _FACTS = _json.load(_f)
CANONICAL_URL = _FACTS["site"]["url"]
LASTMILE_URL = _FACTS["site"]["lastmileUrl"]

# ---------------------------------------------------------------- fonts
FONT_DIR = "/usr/share/fonts/truetype/dejavu"
pdfmetrics.registerFont(TTFont("DVSans", f"{FONT_DIR}/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DVSans-Bold", f"{FONT_DIR}/DejaVuSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("DVSerif", f"{FONT_DIR}/DejaVuSerif.ttf"))
pdfmetrics.registerFont(TTFont("DVSerif-Bold", f"{FONT_DIR}/DejaVuSerif-Bold.ttf"))
pdfmetrics.registerFont(TTFont("DVMono", f"{FONT_DIR}/DejaVuSansMono.ttf"))

# ---------------------------------------------------------------- colors
TEAL = HexColor("#0F766E")
NAVY = HexColor("#1F2A44")
BODY = HexColor("#3D4A5C")
GRAY = HexColor("#6B7686")
FOOTLINE = HexColor("#C9D2DC")
GRID = HexColor("#D6DEE7")
ROW_ALT = HexColor("#EEF2F6")
WHITE = HexColor("#FFFFFF")

PAGE_W, PAGE_H = A4
LM = RM = 56
CONTENT_W = PAGE_W - LM - RM
TM, BM = 78, 66

# ---------------------------------------------------------------- styles
S = {}
S["eyebrow"] = ParagraphStyle(
    "eyebrow", fontName="DVSans-Bold", fontSize=9, leading=12,
    textColor=TEAL, spaceAfter=10)
S["h1"] = ParagraphStyle(
    "h1", fontName="DVSerif-Bold", fontSize=29, leading=34.5,
    textColor=NAVY, spaceAfter=14)
S["h2"] = ParagraphStyle(
    "h2", fontName="DVSans-Bold", fontSize=13, leading=17,
    textColor=NAVY, spaceAfter=6)
S["label"] = ParagraphStyle(
    "label", fontName="DVSans-Bold", fontSize=10, leading=13.5,
    textColor=TEAL, spaceBefore=9, spaceAfter=2.5)
S["body"] = ParagraphStyle(
    "body", fontName="DVSans", fontSize=9.9, leading=15.2,
    textColor=BODY, alignment=TA_LEFT, spaceAfter=6)
S["roles"] = ParagraphStyle(
    "roles", fontName="DVSans", fontSize=8.8, leading=12.5,
    textColor=GRAY, spaceAfter=5)
S["link"] = ParagraphStyle(
    "link", fontName="DVSans", fontSize=9.4, leading=13,
    textColor=TEAL, spaceAfter=4)
S["toc"] = ParagraphStyle(
    "toc", fontName="DVSans", fontSize=10.4, leading=21.5, textColor=TEAL)
S["question"] = ParagraphStyle(
    "question", fontName="DVSans-Bold", fontSize=9.9, leading=14.5,
    textColor=NAVY, spaceBefore=8, spaceAfter=2.5)
S["answer"] = ParagraphStyle(
    "answer", fontName="DVSans", fontSize=9.6, leading=14.2,
    textColor=BODY, spaceAfter=5)
S["code"] = ParagraphStyle(
    "code", fontName="DVMono", fontSize=8.6, leading=13,
    textColor=TEAL, spaceAfter=6)
S["note"] = ParagraphStyle(
    "note", fontName="DVSans", fontSize=8.8, leading=13.2,
    textColor=BODY, spaceAfter=6)
S["th"] = ParagraphStyle(
    "th", fontName="DVSans-Bold", fontSize=9.3, leading=12.5, textColor=WHITE)
S["td"] = ParagraphStyle(
    "td", fontName="DVSans", fontSize=9.0, leading=13, textColor=BODY)


def para(text, style):
    return Paragraph(text, style)


def teal_link(text, url=None):
    if url:
        return para(
            f'<link href="{url}" color="#0F766E">{text}</link>', S["link"])
    return para(text, S["link"])


def data_table(header, rows, widths):
    tdata = [[para(h, S["th"]) for h in header]]
    for r in rows:
        tdata.append([para(c, S["td"]) for c in r])
    t = Table(tdata, colWidths=widths, repeatRows=1, hAlign="LEFT")
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), TEAL),
        ("GRID", (0, 0), (-1, -1), 0.6, GRID),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ]
    for i in range(1, len(tdata)):
        style.append(("BACKGROUND", (0, i), (-1, i), ROW_ALT if i % 2 == 0 else WHITE))
    t.setStyle(TableStyle(style))
    return t


# ---------------------------------------------------------------- pages
def on_cover(canvas, doc):
    canvas.saveState()
    canvas.setFont("DVSans", 8.3)
    canvas.setFillColor(GRAY)
    canvas.setStrokeColor(FOOTLINE)
    canvas.setLineWidth(0.6)
    canvas.line(LM, 46, PAGE_W - RM, 46)
    canvas.drawString(LM, 34, "VAIBHAV BALAN / INTERVIEW HANDBOOK")
    canvas.drawRightString(PAGE_W - RM, 34, f"{doc.page:03d}")
    canvas.restoreState()


def on_main(canvas, doc):
    canvas.saveState()
    # top rule
    canvas.setStrokeColor(TEAL)
    canvas.setLineWidth(2)
    canvas.line(LM, PAGE_H - 52, PAGE_W - RM, PAGE_H - 52)
    # footer
    canvas.setStrokeColor(FOOTLINE)
    canvas.setLineWidth(0.6)
    canvas.line(LM, 46, PAGE_W - RM, 46)
    canvas.setFont("DVSans", 8.3)
    canvas.setFillColor(GRAY)
    canvas.drawString(LM, 34, "VAIBHAV BALAN / INTERVIEW HANDBOOK")
    canvas.drawRightString(PAGE_W - RM, 34, f"{doc.page:03d}")
    canvas.restoreState()


def build_cover(story):
    story.append(Spacer(1, 150))
    story.append(para("VAIBHAV BALAN / INTERVIEW HANDBOOK", S["eyebrow"]))
    story.append(Spacer(1, 6))
    story.append(para("Data Analyst", S["h1"]))
    story.append(para("Interview Handbook", S["h1"]))
    story.append(Spacer(1, 6))
    story.append(para(
        "Portfolio walkthroughs, technical questions and model answers, plus "
        "role-specific interview preparation.", S["body"]))
    story.append(Spacer(1, 22))
    story.append(data_table(
        ["Project walkthroughs", "Questions + answers", "Skill areas"],
        [["7 portfolio builds", "900 across nine skills", "100 per skill"]],
        [CONTENT_W / 3.0] * 3))
    story.append(Spacer(1, 22))
    story.append(para(
        "Prepared for early-career Data Analyst, MIS, BI and Logistics "
        "Analytics interviews. Job search reviewed on 14 November 2026; "
        "handbook updated 19 November 2026.", S["body"]))
    story.append(Spacer(1, 4))
    story.append(teal_link("Open portfolio", CANONICAL_URL))
    story.append(NextPageTemplate("main"))
    story.append(PageBreak())


CONTENT_ITEMS = [
    "Job paths and hiring leads",
    "Hiring leads to check",
    "Readiness drills and interview answers",
    "Logistics Operations & MIS Control Tower",
    "Logistics Delivery Performance Analytics",
    "Workforce Attrition & Retention Analytics",
    "Fleet Operations & Utilization Analytics",
    "Real-Time Sales Analytics Platform",
    "Enterprise Data Warehouse & Self-Service BI",
    "Retail E-commerce & Last-Mile Operations Control Centre",
    "SQL | MySQL and SQL Server",
    "Python | Pandas, NumPy, EDA and Matplotlib",
    "Excel | Reporting, formulas and reconciliation",
    "Power BI | DAX, Power Query, modeling and service",
    "ETL | Data modeling, warehouse and data quality",
    "Logistics and MIS | Delivery, fleet, vendor, billing and exceptions",
    "Business analysis | Statistics, KPI design and communication",
    "Data visualization | Dashboards, EDA and storytelling",
    "API automation | Requests, Flask and refresh operations",
    "Sources and evidence",
]


def build_contents(story):
    story.append(para("HANDBOOK GUIDE", S["eyebrow"]))
    story.append(para("Contents", S["h1"]))
    for item in CONTENT_ITEMS:
        story.append(para(item, S["toc"]))
    story.append(Spacer(1, 14))
    story.append(para(
        "The question bank covers 20 topics per skill. Each topic includes "
        "five prompts covering recall, implementation, validation, failure "
        "diagnosis and a spoken interview answer. The topics within each "
        "module build from standard work to edge cases.", S["body"]))
    story.append(PageBreak())


JOB_ROWS = [
    ["MIS / Reporting Analyst",
     "Recurring Excel and BI reporting, variance checks, refresh ownership.",
     "Control Tower"],
    ["Junior Data Analyst",
     "SQL, Excel, Pandas, KPI interpretation and clear recommendations.",
     "Delivery + Control Tower"],
    ["Logistics / Last-Mile Analyst",
     "Hub, route and courier SLA, capacity and exception reporting.",
     "Control Tower + Delivery"],
    ["Fleet / Transport Analyst",
     "Vehicle availability, downtime, trips and shift reporting.",
     "Fleet"],
    ["Supply Chain / Inventory Analyst",
     "Fill rate, inventory aging, lead times and forecast basics.",
     "Delivery + Fleet"],
    ["Billing / Reconciliation Analyst",
     "Invoice checks, variances and payout controls.",
     "Control Tower"],
    ["BI Analyst / Power BI Developer",
     "Star schema, DAX, report UX, refresh and security.",
     "Enterprise BI + Sales"],
    ["Data Quality / Master Data Analyst",
     "Validation rules, matching, governance and issue tracking.",
     "Control Tower + Enterprise BI"],
    ["Business / Operations Analyst",
     "Requirements, process analysis, KPI definitions and stakeholder decisions.",
     "Control Tower"],
    ["People / WFM Analyst",
     "Headcount, coverage, exits and staffing metrics.",
     "Workforce"],
    ["Sales / E-commerce Analyst",
     "Revenue, AOV, conversion, refunds and segmentation.",
     "Sales"],
    ["Product / Growth Analyst",
     "Funnels, event instrumentation, cohorts and experiments.",
     "Sales"],
    ["Risk / Finance / Procurement Analyst",
     "Controls, variance explanation and domain-specific reporting.",
     "Control Tower"],
    ["Marketing / Customer Insights Analyst",
     "Campaign analysis, segment value, acquisition cost and retention.",
     "Sales + Workforce methods"],
    ["Analytics Engineer Associate",
     "SQL models, versioned tests, incremental loads and orchestration.",
     "Enterprise BI"],
]


def build_job_paths(story):
    story.append(para("TARGET ROLES", S["eyebrow"]))
    story.append(para("Job paths and hiring leads", S["h1"]))
    story.append(para(
        "Prioritize roles that combine Excel reconciliation, operational "
        "KPIs and SQL reporting. For a general data analyst screening, lead "
        "with delivery SQL and show the Control Tower as a second example. "
        "For BI, lead with the warehouse model and report walkthrough.",
        S["body"]))
    story.append(Spacer(1, 8))
    story.append(data_table(
        ["Titles to search", "Typical interview focus", "Portfolio evidence"],
        JOB_ROWS,
        [CONTENT_W * 0.28, CONTENT_W * 0.48, CONTENT_W * 0.24]))
    story.append(Spacer(1, 10))
    story.append(para(
        "Use 0-2 years, trainee, associate, executive and analyst I as "
        "filters. Search Gurugram and Panchkula first, then remote India "
        "and Chandigarh Tricity if location is flexible. Confirm workweek "
        "and shift on the employer listing or with recruitment.", S["note"]))
    story.append(PageBreak())


LEADS = [
    ("Citi \u2014 Data Analyst with SQL/Python/Data Visualization",
     "Gurugram, hybrid. Employer-indexed posting 261001786, dated 12 Nov, "
     "lists 0-2 years and SQL, Python, visualization and Excel. Prepare a "
     "SQL join case and a one-slide business recommendation. Confirm the "
     "live Apply link and workweek.",
     "Listing or search page"),
    ("Citi \u2014 Business Analytics Analyst with SQL, Python",
     "Gurugram, hybrid. Indexed trainee posting 261001788 appeared in "
     "search, but the direct detail page failed on recheck. Search by "
     "requisition ID in Citi Careers.",
     "Listing or search page"),
    ("Champion Products Corp. \u2014 Data Analyst",
     "Panchkula IT Park, in person. The listing states 1+ years and "
     "Monday-Friday, fixed night shift 5:30 p.m.-2:30 a.m. Excel, Power "
     "Query, data integrity and regular reporting align with the flagship. "
     "Confirm the shift and how portfolio experience is considered.",
     "Listing or search page"),
    ("Veracity Software \u2014 Jr Data Analyst",
     "Remote-search lead. Indeed indexing surfaced descriptive analytics "
     "and data extraction. Confirm employer, availability, eligibility and "
     "remote terms before applying.",
     "Listing or search page"),
    ("QuantumLoopAI \u2014 Business Analyst",
     "Remote India lead indexed on the same board. Spreadsheet "
     "interpretation and concise findings are relevant. Verify current "
     "availability, UK-hours overlap and whether the role provides "
     "hands-on data work.",
     "Listing or search page"),
    ("Accenture \u2014 Measurement and Report Analyst",
     "Gurugram stretch role and useful job-description benchmark. The "
     "detailed posting asks for 3-5 years and emphasizes reporting, Excel, "
     "Power BI, procurement and controls. Search for junior reporting "
     "variants.",
     "Listing or search page"),
]


def build_leads(story):
    story.append(para("SEARCH SNAPSHOT / 14 NOVEMBER 2026", S["eyebrow"]))
    story.append(para("Hiring leads to check", S["h1"]))
    for title, body, link_text in LEADS:
        story.append(KeepTogether([
            para(title, S["label"]),
            para(body, S["body"]),
            teal_link(link_text),
        ]))
    story.append(teal_link(
        "Amazon India careers \u2014 search operations, BI and transport "
        "analyst titles"))
    story.append(PageBreak())


DRILL_ROWS = [
    ["25 min", "SQL: calculate weekly courier SLA and rank late routes.",
     "Explicit date and status scope, deterministic dedupe, eligible "
     "denominator, totals reconciled."],
    ["30 min", "Excel: reconcile two vendor-month payout extracts.",
     "Exact match or merged totals, zero-base rule, signed and absolute "
     "variance, traceable exceptions."],
    ["35 min", "Pandas: clean employee, project and exit tables.",
     "Documented types, merge validation, unmatched table, snapshot tenure "
     "and a short QA summary."],
    ["40 min", "Power BI: create hub SLA and route views.",
     "Star schema, DAX measures, independently verified totals, visible "
     "scope and meaningful empty state."],
    ["15 min", "Business case: SLA dropped after new route schedules.",
     "Segment by volume, geography, courier and window, state hypotheses "
     "and propose a measurable test."],
    ["10 min", "Flagship demo for an operations manager.",
     "One flag, one supporting count, one root-cause candidate and one "
     "owned next action."],
]

DRILL_QA = [
    ("Tell me about yourself",
     "I have a B.Tech in Computer Science and Engineering and focus on "
     "SQL, Excel, Python and Power BI for operational reporting. My "
     "portfolio includes seven simulated analytics builds. I usually start "
     "with the MIS Control Tower because it demonstrates the full "
     "workflow: defining service metrics, tracing vendor-month payout gaps "
     "and showing the records behind data-quality alerts."),
    ("Tell me about a mistake",
     "Use a real incident you can describe. An example from the project "
     "domain is a join that multiplied invoice amounts. Explain the "
     "before/after total that revealed it, the join-grain change and the "
     "reconciliation you kept to catch a recurrence."),
    ("What impact did your project have?",
     "Start with an observed demo output, such as four flagged "
     "vendor-month payout differences. Then explain the decision the "
     "workflow supports. Describe savings and effort reduction figures as "
     "modeled estimates and specify the assumptions behind them."),
    ("What to bring to the interview",
     "Open the relevant dashboard and its snapshot, and prepare one "
     "reproducible query or calculation in a small synthetic fixture. Be "
     "ready to explain the metric grain, one failed assumption, and how "
     "you would verify the figure independently."),
]


def build_readiness(story):
    story.append(para("PRACTICE BEFORE APPLYING", S["eyebrow"]))
    story.append(para("Readiness drills", S["h1"]))
    story.append(para(
        "Use the exercises below as timed checks. Give yourself one point "
        "each for correct output, clear business definitions, edge-case "
        "checks, traceability and explanation. Aim for 4/5 on at least "
        "three drills and rehearse your two most relevant projects without "
        "reading the scripts.", S["body"]))
    story.append(Spacer(1, 8))
    story.append(data_table(
        ["Time", "Prompt", "What a good submission shows"],
        DRILL_ROWS,
        [CONTENT_W * 0.11, CONTENT_W * 0.40, CONTENT_W * 0.49]))
    story.append(Spacer(1, 10))
    for q, a in DRILL_QA:
        story.append(para(q, S["label"]))
        story.append(para(a, S["body"]))
    story.append(PageBreak())


PROJECT_7 = {
    "title": "Retail E-commerce & Last-Mile Operations Control Centre",
    "roles": "Logistics Operations Analyst / Last-Mile Operations Analyst / MIS Analyst",
    "link": "Open the live control centre",
    "sections": [
        ("Problem",
         "An operations lead needs one place to watch order flow, hub load, "
         "rider assignments and SLA risk across a retail last-mile network, "
         "and a safe way to rehearse a dispatch day before the same "
         "workflow runs against a real feed."),
        ("Data and grain",
         "The seeded demo covers 10,000+ order rows across 8 hubs, 5 zones, "
         "50 riders and 100+ SKUs with 9 order statuses and 3 alert "
         "severities. Orders, dispatch events and alerts are separate "
         "grains. The dataset intentionally includes duplicates and partial "
         "records so filtering, dedupe and exception logic can be "
         "demonstrated against raw data."),
        ("How it works",
         "A Next.js application serves typed REST API routes over the "
         "seeded simulated dataset with server-side persistence for the "
         "simulated day. The control centre exposes seven linked views - "
         "Overview, Orders, Dispatch, Hubs & Zones, Riders, SLA Alerts and "
         "Analytics - sharing one filter state for date window, hubs, zones "
         "and status. Dispatch runs a rider-assignment state machine from "
         "Ready for Dispatch through Out for Delivery to Delivered, a "
         "simulation generates new order cohorts, the filtered order set "
         "exports to CSV and Reset demo restores the pristine day."),
        ("KPI mathematics",
         "Completion rate uses delivered orders divided by eligible "
         "in-scope orders, and first-attempt success uses successful first "
         "attempts divided by orders with a first attempt. SLA alerts "
         "classify breaches into three severities with a minimum-volume "
         "guard so tiny samples cannot drive escalation. Show numerator and "
         "denominator when a reviewer asks why completion and first-attempt "
         "rates differ."),
        ("Demo sequence",
         "Open Overview for the network KPI strip, then narrow to one hub "
         "and zone. In Dispatch, simulate a new order cohort and assign a "
         "rider to a Ready-for-Dispatch order, advancing it Out for "
         "Delivery and Delivered. Check SLA Alerts for threshold breaches, "
         "export the filtered orders as CSV and finish with Reset demo to "
         "restore the baseline day."),
        ("Validation",
         "Exercise every state-machine transition and confirm totals "
         "reconcile between Overview and the filtered order table. Verify "
         "the CSV export matches the on-screen rows, including headers, and "
         "that empty filter combinations render an explicit empty state. "
         "Confirm Reset demo returns every view to its baseline."),
    ],
    "walkthrough": [
        {"kind": "label", "label": "60-second answer",
         "text": "I built a server-persisted last-mile control centre over "
                 "a simulated retail network of more than 10,000 orders "
                 "across 8 hubs, 5 zones and 50 riders. Seven linked views "
                 "share one filter state, so a reviewer can move from "
                 "network KPIs to a single order without losing scope. "
                 "Dispatch runs a rider-assignment state machine with a "
                 "cohort simulator, CSV export and a one-click reset, and "
                 "every figure is served by typed REST routes over a seeded "
                 "dataset."},
        {"kind": "qa", "q": "What happens when a filter combination returns nothing?",
         "a": "Each view renders an explicit empty state instead of a zero "
              "that reads as measured failure, and the filter summary "
              "restates the active scope."},
        {"kind": "qa", "q": "How do you keep the demo reproducible?",
         "a": "Reset demo restores the seeded baseline day, so the same "
              "walkthrough can be repeated for different reviewers from a "
              "known starting point."},
        {"kind": "qa", "q": "Where does state live?",
         "a": "Server-side typed API routes persist the simulated day; the "
              "browser holds only filter and selection state. That "
              "separation is what makes the figures auditable."},
        {"kind": "label", "label": "Practice SQL (illustrative)",
         "text": "SELECT hub_id, status, COUNT(*) AS orders FROM orders "
                 "WHERE order_date >= @start AND order_date < @end GROUP BY "
                 "hub_id, status ORDER BY hub_id, orders DESC;"},
        {"kind": "image", "image": "lastmile.png"},
    ],
}

PREVIEW_IMAGES = {
    1: None,
    2: "logistics.png",
    3: "workforce.png",
    4: "fleet.png",
    5: "sales.png",
    6: "bi.png",
    7: "lastmile.png",
}

PROJECT_LINKS = {
    7: LASTMILE_URL,
}


def build_projects(story, projects):
    all_projects = list(projects) + [PROJECT_7]
    for idx, p in enumerate(all_projects, 1):
        story.append(para(f"PROJECT {idx} OF 7", S["eyebrow"]))
        story.append(para(p["title"], S["h1"]))
        story.append(para(p["roles"], S["roles"]))
        link_url = PROJECT_LINKS.get(idx)
        story.append(teal_link(p["link"], link_url))
        story.append(Spacer(1, 2))
        for label, text in p["sections"]:
            story.append(para(label, S["label"]))
            story.append(para(text, S["body"]))
        story.append(PageBreak())

        story.append(para(p["title"], S["h2"]))
        story.append(para("INTERVIEW WALKTHROUGH", S["eyebrow"]))
        for token in p["walkthrough"]:
            kind = token["kind"]
            if kind == "label":
                label = token["label"]
                if label == "Portfolio dashboard preview with simulated data":
                    story.append(para(label, S["label"]))
                    img = PREVIEW_IMAGES.get(idx)
                    if img:
                        path = os.path.join(SHOTS, img)
                        if os.path.exists(path):
                            from PIL import Image as PILImage
                            with PILImage.open(path) as im:
                                w, h = im.size
                            iw = CONTENT_W
                            ih = CONTENT_W * h / w
                            story.append(Spacer(1, 4))
                            story.append(Image(path, width=iw, height=ih))
                            story.append(Spacer(1, 4))
                    continue
                story.append(para(label, S["label"]))
                if token.get("text"):
                    is_code = label.startswith("Practice")
                    story.append(
                        para(token["text"], S["code"] if is_code else S["body"]))
            elif kind == "qa":
                story.append(para(token["q"], S["question"]))
                story.append(para(token["a"], S["answer"]))
            elif kind == "image":
                story.append(para(
                    "Portfolio dashboard preview with simulated data",
                    S["label"]))
                img = token.get("image")
                if img:
                    path = os.path.join(SHOTS, img)
                    if os.path.exists(path):
                        from PIL import Image as PILImage
                        with PILImage.open(path) as im:
                            w, h = im.size
                        iw = CONTENT_W
                        ih = CONTENT_W * h / w
                        story.append(Spacer(1, 4))
                        story.append(Image(path, width=iw, height=ih))
                        story.append(Spacer(1, 4))
        story.append(PageBreak())


def build_skills(story, skills):
    for s in skills:
        story.append(para(
            f"SKILL {s['n']} OF 9 / 100 QUESTIONS AND MODEL ANSWERS",
            S["eyebrow"]))
        story.append(para(s["title"], S["h1"]))
        story.append(para(s["intro"], S["body"]))
        for topic in s["topics"]:
            story.append(para(f"{topic['num']} {topic['name']}", S["label"]))
            for qa in topic["qas"]:
                story.append(KeepTogether([
                    para(f"Q{qa['n']:03d} {qa['q']}", S["question"]),
                    para(qa["a"], S["answer"]),
                ]))
        story.append(PageBreak())


def build_sources(story):
    story.append(para("REFERENCES", S["eyebrow"]))
    story.append(para("Sources and evidence", S["h1"]))
    story.append(para("Portfolio source ZIP", S["label"]))
    story.append(para(
        "Project walkthroughs use the embedded resume, portfolio deck, six "
        "dashboard snapshots, screenshots and the browser bundle. The "
        "resume, control centre page and shipped source cover the Control "
        "Tower and the Last-Mile Control Centre. The portfolio deck "
        "describes the other five projects.", S["body"]))
    story.append(para("What the archive supports", S["label"]))
    story.append(para(
        "The archive provides the deployed-style browser mirror, "
        "application wrappers, built JavaScript, documentation and "
        "snapshots. It supports the visible demos and direct inspection of "
        "the flagship calculation logic. The descriptions of standalone "
        "database, Pandas, Flask and Power BI service layers come from "
        "project documentation. Implementation examples in this handbook "
        "are interview exercises. The public portfolio URL "
        "(https://z190eau9y8h1-d.space-z.ai) was reachable and verified "
        "during the 19 November 2026 review.", S["body"]))
    story.append(Spacer(1, 4))
    story.append(teal_link("Portfolio URL", CANONICAL_URL))
    story.append(teal_link("Power BI REST API \u2014 refresh trigger"))
    story.append(teal_link("Power BI REST API \u2014 refresh history"))
    story.append(teal_link("Microsoft Learn \u2014 Power BI data refresh"))
    story.append(Spacer(1, 8))
    story.append(para(
        "Hiring leads link to the employer listing where available and to "
        "a search or job-board source otherwise. Status, experience rules, "
        "hours and pay can change after the search date.", S["note"]))


def main():
    dst = sys.argv[1] if len(sys.argv) > 1 else (
        "download/Vaibhav_Balan_Data_Analyst_Interview_Handbook 19-11-2026.pdf")
    with open(CONTENT, encoding="utf-8") as f:
        data = json.load(f)

    doc = BaseDocTemplate(
        dst, pagesize=A4,
        leftMargin=LM, rightMargin=RM, topMargin=TM, bottomMargin=BM,
        title="Data Analyst Interview Handbook",
        author="Vaibhav Balan",
        subject="Portfolio walkthroughs, technical questions and model answers",
    )
    frame_cover = Frame(LM, BM, CONTENT_W, PAGE_H - TM - BM, id="cover")
    frame_main = Frame(LM, BM, CONTENT_W, PAGE_H - TM - BM, id="main")
    doc.addPageTemplates([
        PageTemplate(id="cover", frames=[frame_cover], onPage=on_cover),
        PageTemplate(id="main", frames=[frame_main], onPage=on_main),
    ])

    story = []
    build_cover(story)
    build_contents(story)
    build_job_paths(story)
    build_leads(story)
    build_readiness(story)
    build_projects(story, data["projects"])
    build_skills(story, data["skills"])
    build_sources(story)

    doc.build(story)
    print(f"wrote {dst}")


if __name__ == "__main__":
    main()
