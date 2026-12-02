import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

/**
 * GET /api/dashboard/[id] — serves the per-dashboard PDF report.
 * Supported ids: bi | fleet | logistics | sales | workforce | lastmile
 *
 * The "Interactive version: open the portfolio at …" link inside each
 * report carries the portfolio's permanent public link
 * (https://z190eau9y8h1-d.space-z.ai) baked in, so the file is served as-is.
 *
 * Disposition: attachment with a branded, recruiter-friendly filename
 * (mirrors the resume route's naming). ?inline=1 serves it inline for
 * browser preview. Cache policy mirrors the portfolio route (private,
 * short max-age) so metadata/content updates propagate quickly.
 */
const DASHBOARDS: Record<string, { file: string; filename: string }> = {
  bi: { file: "dashboard-bi.pdf", filename: "Vaibhav_Balan_Enterprise_BI_Dashboard.pdf" },
  fleet: { file: "dashboard-fleet.pdf", filename: "Vaibhav_Balan_Fleet_Operations_Dashboard.pdf" },
  logistics: {
    file: "dashboard-logistics.pdf",
    filename: "Vaibhav_Balan_Logistics_Delivery_Dashboard.pdf",
  },
  sales: { file: "dashboard-sales.pdf", filename: "Vaibhav_Balan_Sales_Analytics_Dashboard.pdf" },
  workforce: {
    file: "dashboard-workforce.pdf",
    filename: "Vaibhav_Balan_Workforce_Analytics_Dashboard.pdf",
  },
  lastmile: {
    file: "dashboard-lastmile.pdf",
    filename: "Vaibhav_Balan_LastMile_Control_Centre.pdf",
  },
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const board = DASHBOARDS[id];

  if (!board) {
    return NextResponse.json({ error: "Unknown dashboard" }, { status: 404 });
  }

  const inline = new URL(req.url).searchParams.get("inline") === "1";
  const bytes = await readFile(path.join(process.cwd(), "public", "pdf", board.file));

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, max-age=60, must-revalidate",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${board.filename}"`,
    },
  });
}
