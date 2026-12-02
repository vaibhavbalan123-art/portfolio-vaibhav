import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { getRewriteHost } from "@/lib/site-url";
import { patchHtmlDomain } from "@/lib/pdf-patch";

/**
 * GET /api/site — serves the portfolio's production HTML mirror.
 *
 * The mirror carries the portfolio's permanent public link
 * (https://z190eau9y8h1-d.space-z.ai) in its canonical link, og:/twitter:
 * meta tags, JSON-LD person schema and RSC payload. When the site is
 * previewed on a temporary `*.space-z.ai` host, those self-referencing URLs
 * are rewritten to the preview host so the preview stays self-consistent;
 * everywhere else (published deployment, local dev) the mirror is served
 * untouched. Any failure falls back to the original file.
 */

// Always read the mirror fresh from disk — never prerender or reuse a
// compiled response, so mirror edits show up on the next request.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const file = await readFile(
    path.join(process.cwd(), "public", "index-mirror.html")
  );

  let html = file;

  const host = getRewriteHost(req);
  if (host) {
    try {
      html = Buffer.from(
        patchHtmlDomain(file.toString("utf-8"), host),
        "utf-8"
      );
    } catch {
      html = file; // never fail the page because of a rewrite
    }
  }

  return new NextResponse(new Uint8Array(html), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=120, must-revalidate",
    },
  });
}
