/**
 * Generates the raster image assets referenced by metadata/manifest:
 *   public/icon-512.png, public/icon-192.png, public/favicon.ico,
 *   public/og-image.png (1200x630), public/og-lastmile.png (1200x630)
 *
 * SVG rasterization uses sharp (bundled with the project); the .ico wrapper
 * is written with Pillow via a small Python step.
 *
 * Run: node scripts/generate-icons.mjs && python3 scripts/make_favicon.py
 */
import sharp from "sharp";

async function svgPng(size, out) {
  await sharp("public/icon.svg", { density: 96 * (size / 64) })
    .resize(size, size)
    .png()
    .toFile(out);
  console.log("wrote", out);
}

async function ogFrom(src, out, label) {
  const W = 1200, H = 630;
  const base = await sharp(src)
    .resize(W, H, { fit: "cover", position: "attention" })
    .toBuffer();
  // bottom gradient bar + label for brand consistency
  const bar = Buffer.from(
    `<svg width="${W}" height="${H}"><rect width="${W}" height="86" y="${H - 86}" fill="#0a0a0a" opacity="0.82"/>
     <text x="36" y="${H - 44}" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="bold" fill="#ffffff">${label}</text>
     <text x="36" y="${H - 14}" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#f87171">Vaibhav Balan \u2014 simulated demo data \u00b7 z190eau9y8h1-d.space-z.ai</text></svg>`
  );
  await sharp(base)
    .composite([{ input: bar, top: 0, left: 0 }])
    // palette-quantized PNG keeps the 1200x630 social card ~110-180 KB
    // instead of ~580 KB truecolor.
    .png({ palette: true, quality: 90, compressionLevel: 9 })
    .toFile(out);
  console.log("wrote", out);
}

await svgPng(512, "public/icon-512.png");
await svgPng(192, "public/icon-192.png");
await svgPng(32, "public/icon-32.png");
// The homepage OG image ships as public/og-image.png (the single 1200x630
// OG image shared by the Next.js metadata and the prebuilt mirror).
await ogFrom("public/screenshots/logistics.png", "public/og-image.png", "Data Analyst | MIS Analyst | Logistics Operations Analyst");
await ogFrom("public/screenshots/lastmile.png", "public/og-lastmile.png", "Last-Mile Operations Control Centre \u2014 live demo");
console.log("done");
