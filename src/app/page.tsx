import { redirect } from "next/navigation";

/**
 * Root page — safety net.
 *
 * The portfolio is served at `/` through the `beforeFiles` rewrite in
 * `next.config.ts` (`/` -> `/api/site`, which streams the production HTML
 * mirror with every embedded URL rewritten to the host the visitor is
 * using). That rewrite runs before any page route, so this component is
 * normally never rendered.
 *
 * It exists purely as a fallback: if the rewrite config were ever lost or
 * bypassed, visitors are redirected to the `/api/site` handler instead of
 * seeing a placeholder page — the portfolio always wins.
 */
export default function Home() {
  redirect("/api/site");
}
