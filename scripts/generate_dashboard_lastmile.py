"""
Regenerates public/pdf/dashboard-lastmile.pdf — the one-page snapshot of the
Retail E-commerce & Last-Mile Operations Control Centre (Project 7).

Layout mirrors the five dashboard snapshot PDFs (header strip, KPI band,
"What this dashboard shows" bullets, built-with line, try-it-live steps,
footer with the baked portfolio link + simulated-data disclaimer).

Run: python3 scripts/generate_dashboard_lastmile.py
"""
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (
    BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, HRFlowable, Table,
    TableStyle,
)
from reportlab.pdfbase.pdfmetrics import stringWidth

OUT = "public/pdf/dashboard-lastmile.pdf"

# Centralized identity — loaded from src/lib/site-facts.json (single source
# of truth shared with the website, resume generator and consistency gate).
import json
with open("src/lib/site-facts.json", encoding="utf-8") as _f:
    _FACTS = json.load(_f)
SITE = _FACTS["site"]["url"]
LIVE_URL = SITE + "/dashboard/lastmile"

INK = HexColor("#0A0A0A")
MUTED = HexColor("#4B5563")
ACCENT = HexColor("#EF4444")
FOOT = HexColor("#9CA3AF")
SOFT = HexColor("#F3F4F6")

PAGE_W, PAGE_H = A4
MARGIN = 40
CONTENT_W = PAGE_W - 2 * MARGIN

title_st = ParagraphStyle("t", fontName="Helvetica-Bold", fontSize=17,
                          leading=21, textColor=INK)
sub_st = ParagraphStyle("s", fontName="Helvetica", fontSize=9, leading=12,
                        textColor=MUTED)
live_st = ParagraphStyle("live", fontName="Helvetica-Bold", fontSize=8.5,
                         leading=11, textColor=ACCENT, alignment=TA_CENTER)
h_st = ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=11,
                      leading=14, textColor=INK, spaceBefore=10, spaceAfter=2)
kpi_num_st = ParagraphStyle("kn", fontName="Helvetica-Bold", fontSize=14,
                            leading=17, textColor=INK, alignment=TA_CENTER)
kpi_lbl_st = ParagraphStyle("kl", fontName="Helvetica-Bold", fontSize=6.6,
                            leading=8.5, textColor=MUTED, alignment=TA_CENTER)
kpi_sub_st = ParagraphStyle("ks", fontName="Helvetica", fontSize=7,
                            leading=9, textColor=FOOT, alignment=TA_CENTER)
body_st = ParagraphStyle("b", fontName="Helvetica", fontSize=9, leading=12.5,
                         textColor=INK)
bullet_st = ParagraphStyle("bl", fontName="Helvetica", fontSize=9, leading=12.5,
                           textColor=INK, leftIndent=10, bulletIndent=0,
                           spaceBefore=1.5, spaceAfter=1.5)
muted_st = ParagraphStyle("m", fontName="Helvetica", fontSize=8.5,
                          leading=11.5, textColor=MUTED)
num_st = ParagraphStyle("n", fontName="Helvetica", fontSize=9, leading=13,
                        textColor=INK, leftIndent=14, firstLineIndent=-14,
                        spaceBefore=1.5, spaceAfter=1.5)
foot_st = ParagraphStyle("f", fontName="Helvetica", fontSize=8, leading=11,
                         textColor=MUTED, alignment=TA_CENTER)

FOOTER_LEFT = ("Vaibhav Balan \u00b7 Last-Mile Operations Control Centre \u2014 "
               "Dashboard Snapshot   ")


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


def bullet(text):
    return Paragraph(text, bullet_st, bulletText="\u2022")


story = []

# header
hdr = Table(
    [[Paragraph("Retail E-commerce &amp; Last-Mile Operations Control Centre", title_st),
      Paragraph("LIVE DEMO \u00b7 SNAPSHOT", live_st)],
     [Paragraph("Last-Mile Ops \u00b7 Demo Analytics Workspace \u2014 Project 7, live at "
                f'<a href="{LIVE_URL}">{LIVE_URL}</a>', sub_st), ""]],
    colWidths=[CONTENT_W - 150, 150],
)
hdr.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ("TOPPADDING", (0, 0), (-1, -1), 0),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
]))
story.append(hdr)
story.append(HRFlowable(width="100%", thickness=0.8, color=ACCENT, spaceBefore=3, spaceAfter=8))

# KPI band
kpis = [
    ("10,000+", "ORDER ROWS (30 DAYS)", "duplicates injected & quarantined"),
    ("8 \u00d7 5", "FULFILMENT HUBS \u00d7 ZONES", "50 riders on a scored roster"),
    ("9 \u00d7 3", "STATUSES \u00d7 ALERT LEVELS", "7-stage pipeline + exceptions"),
    ("26+", "LIVE DISPATCH QUEUE", "Ready for Dispatch at any hour"),
    ("3", "ALERT SEVERITIES", "Critical / Warning / Normal feed"),
    ("CSV", "ONE-CLICK EXPORT", "honours the active filters"),
]
row = [[Paragraph(n, kpi_num_st) for n, _, _ in kpis],
       [Paragraph(l, kpi_lbl_st) for _, l, _ in kpis],
       [Paragraph(s, kpi_sub_st) for _, _, s in kpis]]
tbl = Table(row, colWidths=[CONTENT_W / 6.0] * 6)
tbl.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 2),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ("LEFTPADDING", (0, 0), (-1, -1), 2),
    ("RIGHTPADDING", (0, 0), (-1, -1), 2),
    ("BACKGROUND", (0, 0), (-1, -1), SOFT),
]))
story.append(tbl)

story.append(Paragraph("What this dashboard shows", h_st))
story.append(HRFlowable(width="100%", thickness=0.8, color=ACCENT, spaceBefore=0, spaceAfter=4))
story.append(bullet(
    "<b>Order explorer</b> \u2014 searchable, sortable, paginated book of 10,000+ simulated orders "
    "with inline data-quality flags (duplicate records quarantined, missing timestamps surfaced) "
    "and a per-order journey tracker."))
story.append(bullet(
    "<b>Dispatch control centre</b> \u2014 the unassigned Ready-for-Dispatch queue, one-click rider "
    "assignment and lifecycle-legal status transitions (Packed \u2192 Ready \u2192 Rider Assigned \u2192 "
    "Out for Delivery \u2192 Delivered, with Cancelled and Failed Delivery branches). A "
    "\u201cSimulate new orders\u201d control injects a live cohort; Reset demo restores the pristine day."))
story.append(bullet(
    "<b>SLA computation</b> \u2014 per-order promised vs actual outcomes rolled into hub, zone and "
    "rider scorecards; a live anomaly feed in three severities with drill-down to the orders "
    "behind each alert."))
story.append(bullet(
    "<b>Visual analytics</b> \u2014 hourly volume, cancellation reasons, SLA breach pockets and "
    "hub/utilization views; every KPI responds to the shared hub / zone / status filters."))

story.append(Spacer(1, 6))
story.append(Paragraph(
    "<b>How it works:</b> the dataset is a deterministic 30-day simulation (seeded generator; "
    "clearly labeled demo data). Every KPI is computed server-side by typed Next.js API routes over "
    "the seeded dataset and visualised in the browser \u2014 none hardcoded. Operator actions are "
    "persisted to SQLite (persist-first) and replayed for the current simulated day.", body_st))
story.append(Spacer(1, 4))
story.append(Paragraph(
    "Built with: Next.js 16 \u00b7 TypeScript \u00b7 React \u00b7 Recharts \u00b7 TanStack Query \u00b7 "
    "Prisma (SQLite) \u00b7 typed API routes", muted_st))

story.append(Paragraph("Try it live in 60 seconds", h_st))
story.append(HRFlowable(width="100%", thickness=0.8, color=ACCENT, spaceBefore=0, spaceAfter=4))
story.append(Paragraph(
    f'1. Open <a href="{LIVE_URL}">{LIVE_URL}</a> \u2014 the control centre loads its own page.',
    num_st))
story.append(Paragraph(
    "2. Dispatch tab \u2014 press \u201cSimulate new orders\u201d, then assign a rider to a "
    "Ready-for-Dispatch order and advance it to Out for Delivery.", num_st))
story.append(Paragraph(
    "3. Watch the KPI strip, hub scorecards and SLA anomaly feed react; filter to one hub, then "
    "export the filtered book with one-click CSV.", num_st))

story.append(Spacer(1, 10))
story.append(HRFlowable(width="100%", thickness=0.5, color=FOOT, spaceAfter=4))
story.append(Paragraph(
    "All data is simulated. No real company or customer data is used. Figures are demonstration "
    "data, fully reproducible in the live viewer.",
    foot_st))
story.append(Paragraph(
    f'Interactive version: open <a href="{LIVE_URL}">{LIVE_URL}</a> \u2014 order explorer, dispatch '
    "board, scorecards and alerts all respond live.",
    foot_st))

doc = BaseDocTemplate(
    OUT, pagesize=A4,
    leftMargin=MARGIN, rightMargin=MARGIN, topMargin=40, bottomMargin=34,
    title="Last-Mile Operations Control Centre \u2014 Vaibhav Balan",
    author="Vaibhav Balan",
    subject="One-page snapshot of the live Last-Mile Operations Control Centre (simulated demo data)",
    creator="ReportLab",
)
frame = Frame(MARGIN, 34, CONTENT_W, PAGE_H - 40 - 34, leftPadding=0,
              rightPadding=0, topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=on_page)])
doc.build(story)
print("WROTE", OUT)
