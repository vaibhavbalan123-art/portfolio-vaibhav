"""
Phase 1 F7 PDF rectification — document metadata.

Adds Title / Author document metadata to the dashboard snapshot PDFs,
which previously shipped with none. (The legacy workspace-header relabel
that this script also performed in Phase 1 has been retired: every shipped
PDF has been regenerated or patched, and the lastmile snapshot now comes
from its own generator.)

Run: python3 scripts/patch-pdf-branding.py
"""
import pikepdf

AUTHOR = "Vaibhav Balan"

METADATA = {
    "public/pdf/dashboard-bi.pdf": "Enterprise BI Portal Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-fleet.pdf": "Fleet Operations Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-logistics.pdf": "Logistics Delivery Performance Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-sales.pdf": "Real-Time Sales Analytics Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-workforce.pdf": "Workforce Analytics Dashboard — Vaibhav Balan",
    "public/pdf/dashboard-lastmile.pdf": "Last-Mile Operations Control Centre — Vaibhav Balan",
}


def main():
    # Title / Author metadata for the dashboard snapshot PDFs
    for path, title in METADATA.items():
        with pikepdf.open(path, allow_overwriting_input=True) as pdf:
            with pdf.open_metadata() as meta:
                meta["dc:title"] = title
                meta["dc:creator"] = [AUTHOR]
            di = pdf.docinfo
            di["/Title"] = title
            di["/Author"] = AUTHOR
            pdf.save(path)
        print(f"{path}: Title/Author set")


if __name__ == "__main__":
    main()
