import { NextResponse } from "next/server";

/**
 * Framing policy: intentionally permissive (no X-Frame-Options / no
 * frame-ancestors). Do NOT re-add a frame-blocking header here.
 *
 * Why permissive:
 * 1. The sandbox preview panel embeds the site in a cross-origin iframe
 *    served from `preview-chat-<session>.space-z.ai` while the chat UI
 *    hosting that iframe lives on a different origin. Any blanket
 *    `X-Frame-Options: SAMEORIGIN` makes browsers render
 *    "preview-chat-… refused to connect" instead of the site.
 * 2. A per-host policy (skip the header on `preview-chat-*` hosts) was
 *    attempted and DOES NOT WORK: the outer platform gateway (Aliyun
 *    Function Compute) rewrites both `Host` and `x-forwarded-host` to its
 *    own internal domain (`*.fcapp.run`) before requests reach this app,
 *    so the app can never observe which public hostname it is serving
 *    under. Verified empirically via a debug response header.
 * 3. Since preview and production traffic are indistinguishable at the
 *    application layer, the header must be omitted for both. Clickjacking
 *    exposure is accepted: this is a public, read-only portfolio with no
 *    authenticated actions or state-changing endpoints of value.
 */
export function proxy() {
  return NextResponse.next();
}

export default proxy;
