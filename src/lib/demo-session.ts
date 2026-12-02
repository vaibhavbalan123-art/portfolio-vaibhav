import { randomBytes } from "crypto";

/**
 * Anonymous demo-session attribution.
 *
 * The dispatch board is a SHARED demo: every visitor sees the collective
 * state. A short-lived `lm_session` cookie attributes each mutation so a
 * visitor can undo their OWN actions with "Reset demo" without wiping the
 * board for everyone else. The cookie carries no identity — it is a random
 * 32-hex token scoped to the demo, HttpOnly, 30-minute lifetime.
 */

export const DEMO_SESSION_COOKIE = "lm_session";
const SESSION_RE = /^[a-f0-9]{32}$/;

/** Extract the current session id from the request cookie header (or null). */
export function getDemoSessionId(req: Request): string | null {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === DEMO_SESSION_COOKIE) {
      const value = rest.join("=");
      if (SESSION_RE.test(value)) return value;
      return null;
    }
  }
  return null;
}

/** Create a fresh session token. */
export function newDemoSessionId(): string {
  return randomBytes(16).toString("hex");
}

/** Set-Cookie header value that establishes the session for 30 minutes.
 *  Secure is added in production builds: the public deployment is served
 *  over HTTPS (the cookie attribute is enforced by the browser against the
 *  page protocol, so the internal HTTP hop to Next does not matter), while
 *  local dev and curl-based QA keep working over plain HTTP. */
export function demoSessionCookie(id: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${DEMO_SESSION_COOKIE}=${id}; Path=/; Max-Age=1800; SameSite=Lax; HttpOnly${secure}`;
}
