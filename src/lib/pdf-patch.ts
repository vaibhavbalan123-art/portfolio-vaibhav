/**
 * Dynamic asset patching — HTML mirror only.
 *
 * Every downloadable asset (resume PDF, portfolio deck, the five dashboard
 * reports) has the portfolio's public link
 * (`https://z190eau9y8h1-d.space-z.ai`) **baked in at build time**, so PDFs
 * always carry a working, shareable link regardless of where they are
 * opened — no runtime patching (and no Python/pikepdf dependency, which is
 * unavailable on the published deployment) is needed for them.
 *
 * The HTML mirror is the one asset that still gets a light on-the-fly
 * rewrite: when the site is previewed on a temporary `*.space-z.ai` host,
 * its self-referencing URLs (canonical link, og:/twitter: meta tags,
 * JSON-LD, RSC payload) are rewritten to that host so the preview stays
 * self-consistent. On the published deployment (served behind its platform
 * origin) and locally, the mirror is served untouched with the permanent
 * link. Any failure falls back to the original bytes.
 */

import { BAKED_DOMAIN, isSpaceZHost } from "@/lib/site-url";

/**
 * Rewrite the mirror's baked domain to `newDomain`.
 * Returns the original HTML unless `newDomain` is a different, valid
 * `*.space-z.ai` host (i.e. a preview host).
 */
export function patchHtmlDomain(html: string, newDomain: string): string {
  if (!newDomain || newDomain === BAKED_DOMAIN) return html;
  if (!isSpaceZHost(newDomain)) return html;
  return html.split(BAKED_DOMAIN).join(newDomain);
}
