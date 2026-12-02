/**
 * Host / public-URL helpers.
 *
 * The portfolio's public link is `https://z190eau9y8h1-d.space-z.ai` and that
 * domain is **baked into every asset** (resume PDF, portfolio deck, dashboard
 * reports, HTML mirror) so documents always carry a working link no matter
 * where they are opened. When the public domain changes, update it here AND
 * in `scripts/generate_resume.py` (SITE), then regenerate the PDFs (see
 * `scripts/patch-pdf-urls.py`) and the HTML mirror.
 *
 * Runtime rewriting is intentionally narrow: when the site is previewed on a
 * different temporary `*.space-z.ai` host (e.g. the in-chat preview panel),
 * the HTML mirror's self-referencing URLs (canonical, og:, JSON-LD) are
 * rewritten to that host so the preview stays self-consistent. On any other
 * host — the published deployment (which the app sees as its fcapp.run
 * origin), a custom domain, or local dev — nothing is rewritten and the
 * baked permanent link is served untouched.
 */

/** The permanent public link baked into all portfolio assets. */
export const BAKED_DOMAIN = "z190eau9y8h1-d.space-z.ai";

const LOCAL_HOST_PATTERN =
  /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|::1|host\.docker\.internal)$/i;

/** True when `host` is a `*.space-z.ai` subdomain (platform preview/publish hosts). */
export function isSpaceZHost(host: string): boolean {
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.space-z\.ai$/i.test(
    host
  );
}

/**
 * Extract the public hostname of the current request.
 * Returns `null` for local/internal addresses (dev, health checks).
 */
export function getPublicHost(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-host");
  const raw = (forwarded || req.headers.get("host") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (!raw) return null;

  // Strip an explicit port (the public gateway serves on 443 without one).
  const host = raw.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  if (!host) return null;

  // Reject local / loopback / internal names.
  if (LOCAL_HOST_PATTERN.test(host)) return null;
  if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localdomain")) {
    return null;
  }

  // A public host must contain at least one dot.
  if (!host.includes(".")) return null;

  // Basic hostname sanity: letters, digits, hyphens and dots only.
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
    return null;
  }

  return host;
}

/**
 * The host whose URL should replace the baked domain in the HTML mirror —
 * or `null` when the mirror should be served untouched.
 *
 * Only temporary `*.space-z.ai` preview hosts (different from the baked
 * permanent link) trigger a rewrite. Published deployments are served behind
 * other hostnames and must keep the permanent link.
 */
export function getRewriteHost(req: Request): string | null {
  const host = getPublicHost(req);
  if (!host) return null;
  if (!isSpaceZHost(host)) return null;
  if (host === BAKED_DOMAIN.toLowerCase()) return null;
  return host;
}
