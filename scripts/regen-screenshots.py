"""
Rectification 26-11-2026 — regenerate the five stale dashboard screenshots
from the live interactive dashboards and swap them into the snapshot PDFs.

Why: the shipped screenshots pre-dated several rectifications and showed
figures/wording that contradict the canonical surfaces:
  fleet      : 87.3% utilization / 13.0% downtime  -> live is 88.2% / 11.8%
  logistics  : 92.1% on-time / 31 min / 1,019 delayed -> live is 94.2% / 33 min / 748
  sales      : 4.8% conversion                     -> live is 4.82%
  workforce  : "per client project" + retailer-brand axis labels + "Achieved
               AED 80K+"                          -> live is "per project" +
               Project A–I labels + honest estimate wording
  lastmile   : retired "Carrefour" banner wording + pre-rectification UI
               (failed-attempts caption, no failedOrders KPI)

Captures were taken at viewport 1344x852; the modal dialog sits at
(34,34) sized 1277x784 — cropped and resized to the canonical 1280x788.
The Last-Mile capture is a direct 1280x788 viewport shot.

Also swaps the embedded /FlateDecode /DeviceRGB 1280x788 image XObject in
the four snapshot PDFs (bi's screenshot was verified consistent and keeps
its original capture).

Run: python3 scripts/regen-screenshots.py --apply
"""
import io
import sys
import zipfile

from PIL import Image

MODAL = (34, 34, 34 + 1277, 34 + 784)  # dialog rect at the capture viewport
TARGET = (1280, 788)

CAPS = {
    "fleet": ("scripts/captures/cap-fleet.png", True),
    "logistics": ("scripts/captures/cap-logistics.png", True),
    "sales": ("scripts/captures/cap-sales.png", True),
    "workforce": ("scripts/captures/cap-workforce.png", True),
    "lastmile": ("scripts/captures/cap-lastmile.png", False),
}

PDF_IMAGE_SWAP = {
    "public/pdf/dashboard-fleet.pdf": "fleet",
    "public/pdf/dashboard-logistics.pdf": "logistics",
    "public/pdf/dashboard-sales.pdf": "sales",
    "public/pdf/dashboard-workforce.pdf": "workforce",
}

# the processed PNG bytes per screenshot, built once, reused for every PDF swap
processed = {}


def _png_idat(png_bytes: bytes) -> bytes:
    """Concatenated IDAT payload of a PNG (already zlib, PNG row-filtered)."""
    idat = b""
    i = 8  # skip signature
    while i < len(png_bytes):
        length = int.from_bytes(png_bytes[i : i + 4], "big")
        ctype = png_bytes[i + 4 : i + 8]
        if ctype == b"IDAT":
            idat += png_bytes[i + 8 : i + 8 + length]
        i += 12 + length
    return idat


def build_images():
    for name, (path, is_modal) in CAPS.items():
        img = Image.open(path)
        if is_modal:
            img = img.crop(MODAL)
        if img.size != TARGET:
            img = img.resize(TARGET, Image.LANCZOS)
        out = f"public/screenshots/{name}.png"
        img.save(out, "PNG", optimize=True)
        img.save(f"public/screenshots/{name}.webp", "WEBP", quality=90, method=6)
        buf = io.BytesIO()
        img.convert("RGB").save(buf, "PNG", optimize=True)
        processed[name] = _png_idat(buf.getvalue())
        print(f"{out}: {img.size} written (+ .webp)")


def swap_pdf_images():
    import pikepdf
    decode_parms = pikepdf.Dictionary(
        Predictor=15, Colors=3, BitsPerComponent=8, Columns=TARGET[0]
    )
    for pdf_path, name in PDF_IMAGE_SWAP.items():
        idat = processed[name]
        with pikepdf.open(pdf_path, allow_overwriting_input=True) as pdf:
            swapped = 0
            for page in pdf.pages:
                xobjs = page.get("/Resources", {}).get("/XObject", {})
                for key, x in xobjs.items():
                    xo = x
                    if xo.get("/Subtype") != pikepdf.Name("/Image"):
                        continue
                    if int(xo.Width) != TARGET[0] or int(xo.Height) != TARGET[1]:
                        continue
                    if xo.get("/ColorSpace") != pikepdf.Name("/DeviceRGB"):
                        continue
                    # PNG-IDAT payload is already zlib/PNG-filtered: store as-is
                    # with FlateDecode + PNG predictor (never double-compress)
                    xo.write(
                        idat,
                        filter=pikepdf.Name("/FlateDecode"),
                        decode_parms=decode_parms,
                    )
                    swapped += 1
            pdf.save(pdf_path)
        print(f"{pdf_path}: {swapped} image object(s) swapped")


if __name__ == "__main__":
    if "--apply" not in sys.argv:
        print("dry run — pass --apply")
        sys.exit(0)
    build_images()
    swap_pdf_images()
    print("done")
