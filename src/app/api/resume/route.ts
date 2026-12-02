import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

/**
 * GET /api/resume — serves the resume PDF.
 *
 * The PDF has the portfolio's permanent public link
 * (https://z190eau9y8h1-d.space-z.ai) baked into the header contact line,
 * page footers and link annotations.
 *
 * Disposition:
 *   default            → inline (opens in the browser tab / preview)
 *   ?download=1        → attachment ("Download Resume" buttons link here,
 *                        reinforced by the anchor's download attribute)
 */
export async function GET(req: Request) {
  const download = new URL(req.url).searchParams.get("download") === "1";
  const file = await readFile(path.join(process.cwd(), "public", "pdf", "resume.pdf"));

  return new NextResponse(new Uint8Array(file), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="Vaibhav_Balan_Resume.pdf"`,
    },
  });
}
