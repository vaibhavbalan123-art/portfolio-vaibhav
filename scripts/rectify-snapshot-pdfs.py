"""
Rectification 26-11-2026 — content fixes for the five static dashboard
snapshot PDFs (bi, fleet, logistics, sales, workforce), plus Title/Author
metadata (absorbing the branding step for these files so one script keeps
content and metadata in sync).

Patches (all guarded — every needle must occur EXACTLY `count` times in the
page content stream or the script aborts before writing anything):
  fleet     : UTILIZATION 87.3% -> 88.2% (asset-weighted, see site-facts.json);
              DOWNTIME 13.0% -> 11.8% (complement);
              composition "395+ bikes, 140+ cars, 36+ vans" -> exact counts
              (the "+"s implied approximate counts; the mirror states exact).
  workforce : "nine client projects" -> "nine demo projects" (the dataset is
              simulated; it must not read as client work — Phase 3C rule);
              "80K+ annual retention saving" -> "80K annual retention-savings
              estimate" (scenario estimate, not a realized saving).

Run: python3 scripts/rectify-snapshot-pdfs.py [--verify]
  default : apply patches + metadata
  --verify: only check every needle post-condition (used by build:pdfs)
"""
import sys

import pikepdf

AUTHOR = "Vaibhav Balan"

TITLES = {
    "public/pdf/dashboard-bi.pdf": "Enterprise BI Portal Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-fleet.pdf": "Fleet Operations Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-logistics.pdf": "Logistics Delivery Performance Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-sales.pdf": "Real-Time Sales Analytics Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-workforce.pdf": "Workforce Analytics Dashboard — Vaibhav Balan",
}

# (pdf, old, new, expected_count)
CONTENT_EDITS = [
    ("public/pdf/dashboard-fleet.pdf", "(87.3%)", "(88.2%)", 1),
    ("public/pdf/dashboard-fleet.pdf", "(13.0%)", "(11.8%)", 1),
    ("public/pdf/dashboard-fleet.pdf",
     "395+ bikes, 140+ cars, 36+ vans tracked in real time",
     "395 bikes, 140 cars, 36 vans tracked in real time", 1),
    ("public/pdf/dashboard-workforce.pdf", "nine client projects", "nine demo projects", 1),
    ("public/pdf/dashboard-workforce.pdf",
     "80K+ annual retention saving.",
     "80K annual retention-savings estimate.", 1),
]

# figures that must appear in the text layer after patching (drift guard)
POST_CONDITIONS = {
    "public/pdf/dashboard-fleet.pdf": ["88.2%", "11.8%", "395 bikes, 140 cars, 36 vans", "571", "6,372"],
    "public/pdf/dashboard-workforce.pdf": ["nine demo projects", "80K annual retention-savings estimate.", "596", "12.4%"],
    "public/pdf/dashboard-logistics.pdf": ["18,420", "94.2%", "33 min", "748", "313", "1,628 deliveries"],
    "public/pdf/dashboard-sales.pdf": ["52,847", "37,402", "$12.4M", "$234.7", "4.82%", "1.9%"],
    "public/pdf/dashboard-bi.pdf": ["117,432", "240ms", "2.4 min", "ACTIVE USERS", "re:^32$"],
}


def apply_patches():
    by_pdf = {}
    for pdf, old, new, count in CONTENT_EDITS:
        by_pdf.setdefault(pdf, []).append((old, new, count))

    errors = []
    for pdf, edits in by_pdf.items():
        with pikepdf.open(pdf) as p:
            for page in p.pages:
                page.contents_coalesce()
                data = page.Contents.read_bytes().decode("latin-1")
                for old, new, count in edits:
                    actual = data.count(old)
                    done = actual == 0 and data.count(new) >= count  # already applied
                    if actual != count and not done:
                        errors.append(f"{pdf}: needle {old[:50]!r} occurs {actual}x, expected {count}x")

    if errors:
        print("ABORT — needle count mismatches:")
        for e in errors:
            print("  " + e)
        return 1

    for pdf, edits in by_pdf.items():
        with pikepdf.open(pdf, allow_overwriting_input=True) as p:
            for page in p.pages:
                page.contents_coalesce()
                data = page.Contents.read_bytes().decode("latin-1")
                for old, new, _ in edits:
                    data = data.replace(old, new)
                page.Contents.write(data.encode("latin-1"))
            with p.open_metadata() as meta:
                meta["dc:title"] = TITLES[pdf]
                meta["dc:creator"] = [AUTHOR]
            di = p.docinfo
            di["/Title"] = TITLES[pdf]
            di["/Author"] = AUTHOR
            p.save(pdf)
        print(f"{pdf}: content patched, Title/Author set")
    return 0


def verify():
    import re
    import subprocess
    errors = 0
    for pdf, needles in POST_CONDITIONS.items():
        text = subprocess.run(["pdftotext", pdf, "-"], capture_output=True, text=True).stdout
        for s in needles:
            if s.startswith("re:"):
                if not re.search(s[3:], text, re.M):
                    print(f"FAIL {pdf} missing canonical figure (regex): {s!r}")
                    errors += 1
            elif s not in text:
                print(f"FAIL {pdf} missing canonical figure: {s!r}")
                errors += 1
        for stale in ["87.3%", "13.0%", "nine client projects", "80K+ annual"]:
            if stale in text:
                print(f"FAIL {pdf} still contains stale string: {stale!r}")
                errors += 1
    if errors:
        print(f"{errors} snapshot verification check(s) failed")
        return 1
    print(f"snapshot verification passed ({len(POST_CONDITIONS)} PDFs)")
    return 0


if __name__ == "__main__":
    if "--verify" in sys.argv:
        sys.exit(verify())
    sys.exit(apply_patches())
