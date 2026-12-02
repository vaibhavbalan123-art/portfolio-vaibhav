import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

/**
 * GET /api/portfolio — serves the full portfolio PDF.
 *
 * Links inside the PDF (page footers, contact header, the clickable
 * dashboards link) carry the portfolio's permanent public link
 * (https://z190eau9y8h1-d.space-z.ai) baked in, so the file is served as-is.
 */
export async function GET() {
  const file = await readFile(
    path.join(process.cwd(), "public", "pdf", "portfolio.pdf")
  );

  return new NextResponse(new Uint8Array(file), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, max-age=60, must-revalidate",
      "Content-Disposition": 'attachment; filename="Vaibhav_Balan_Portfolio.pdf"',
    },
  });
}
