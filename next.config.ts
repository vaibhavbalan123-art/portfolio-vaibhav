import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // gzip/brotli compression for the served HTML (the mirror is ~485 KB raw,
  // ~50 KB gzipped) — dev server skips it, production standalone applies it.
  compress: true,
  // Don't advertise the framework version.
  poweredByHeader: false,
  // Baseline security headers for every route (mirror, APIs, dashboard).
  // A strict CSP is intentionally omitted: the prebuilt homepage mirror
  // ships inline scripts/styles that would break under nonce hashing.
  //
  // X-Frame-Options is intentionally NOT set anywhere in this app. A
  // blanket SAMEORIGIN broke the sandbox preview panel, which embeds the
  // site in a cross-origin iframe (preview-chat-<session>.space-z.ai) and
  // made browsers show "refused to connect". A per-host policy is also
  // impossible: the outer platform gateway rewrites Host/x-forwarded-host
  // to *.fcapp.run, so the app cannot know which public hostname it
  // serves. See src/proxy.ts for the full rationale.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        // The precompiled mirror is served through / (src/app/api/site);
        // the raw static file must stay out of search indexes.
        source: "/index-mirror.html",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      // Serve the portfolio through the dynamic routes so every embedded
      // URL (meta tags, footers, links) always matches the host the
      // visitor is using. beforeFiles runs ahead of public static files.
      beforeFiles: [
        { source: "/", destination: "/api/site" },
        { source: "/index.html", destination: "/api/site" },
        { source: "/pdf/resume.pdf", destination: "/api/resume" },
        { source: "/pdf/portfolio.pdf", destination: "/api/portfolio" },
        { source: "/pdf/dashboard-bi.pdf", destination: "/api/dashboard/bi" },
        {
          source: "/pdf/dashboard-fleet.pdf",
          destination: "/api/dashboard/fleet",
        },
        {
          source: "/pdf/dashboard-logistics.pdf",
          destination: "/api/dashboard/logistics",
        },
        {
          source: "/pdf/dashboard-sales.pdf",
          destination: "/api/dashboard/sales",
        },
        {
          source: "/pdf/dashboard-workforce.pdf",
          destination: "/api/dashboard/workforce",
        },
        {
          source: "/pdf/dashboard-lastmile.pdf",
          destination: "/api/dashboard/lastmile",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
