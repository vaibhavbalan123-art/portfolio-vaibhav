/**
 * Minimal in-memory sliding-window rate limiter.
 *
 * Suitable for a single-process deployment guarding lightweight public
 * endpoints (contact form, demo mutations). Not a distributed limiter —
 * that would require shared infrastructure (Redis) which this project
 * deliberately avoids.
 *
 * The bucket map lives on `globalThis` so Next.js dev re-bundling (one
 * module instance per route entry) still shares a single limiter, matching
 * the pattern used by the lastmile store.
 */

import { createHmac, randomBytes } from "crypto";

const globalRef = globalThis as unknown as {
  __rateLimitBuckets?: Map<string, Bucket>;
};

interface Bucket {
  times: number[];
  /** The window this key was created with — sweeping must not mix windows. */
  windowMs: number;
}

const buckets: Map<string, Bucket> = (globalRef.__rateLimitBuckets ??=
  new Map());

export interface RateLimitResult {
  /** true when the request is allowed. */
  ok: boolean;
  /** seconds until the client may retry (0 when allowed). */
  retryAfterSec: number;
  /** calls remaining in the current window (0 when blocked). */
  remaining: number;
}

/** Opportunistic sweep cadence — keeps the map bounded without a timer. */
let callsSinceSweep = 0;

/**
 * Record one call for `key` and report whether it is within `limit` calls
 * per `windowMs`. Expired timestamps are dropped lazily; fully expired
 * buckets are swept opportunistically (every 256 calls, each bucket judged
 * against its OWN window) so the map cannot grow without bound.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();

  if (++callsSinceSweep >= 256) {
    callsSinceSweep = 0;
    for (const [k, b] of buckets) {
      const alive = b.times.filter((t) => now - t < b.windowMs);
      if (alive.length === 0) buckets.delete(k);
      else b.times = alive;
    }
  }

  const bucket = buckets.get(key);
  if (!bucket) {
    buckets.set(key, { times: [now], windowMs });
    return { ok: true, retryAfterSec: 0, remaining: limit - 1 };
  }

  // Drop timestamps outside the window.
  const fresh = bucket.times.filter((t) => now - t < windowMs);
  if (fresh.length >= limit) {
    const oldest = Math.min(...fresh);
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    buckets.set(key, { times: fresh, windowMs });
    return { ok: false, retryAfterSec, remaining: 0 };
  }

  fresh.push(now);
  buckets.set(key, { times: fresh, windowMs });
  return { ok: true, retryAfterSec: 0, remaining: limit - fresh.length };
}

/**
 * Client IP from platform headers; `null` when none is present.
 *
 * L-6 — prefer the RIGHTMOST entry of x-forwarded-for. XFF is appended
 * left-to-right by every proxy hop, so anything on the LEFT is
 * client-controlled: a caller can send `x-forwarded-for: 1.2.3.4` and the
 * (honest) gateway appends the real client IP, producing
 * "1.2.3.4, <real-ip>". Taking the first entry let clients spoof a cheap
 * identity (and rotate rate-limit buckets / pollute persisted abuse
 * trails). The rightmost entry is the one OUR gateway appended and is the
 * only trustworthy value without a trusted-proxy-count configuration.
 * Fallback: x-real-ip (set by the same gateway), then null — Next.js route
 * handlers expose no socket peer, and callers already fall back to the
 * "unknown" bucket key when this returns null.
 */
export function clientIp(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const entries = forwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (entries.length > 0) return entries[entries.length - 1];
  }
  const real = req.headers.get("x-real-ip");
  const raw = (real ?? "").trim();
  return raw || null;
}

/**
 * Per-process fallback salt used ONLY for transient, in-memory rate-limit
 * keys. The buckets die with the process, so a random per-boot salt gives
 * the same privacy as a configured one — without breaking the demo board
 * when CONTACT_IP_SALT is not configured.
 */
const TRANSIENT_SALT = randomBytes(32).toString("hex");

function hmac(ip: string, salt: string): string {
  return createHmac("sha256", salt)
    .update("client-ip:" + ip)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Salted hash for transient rate-limit keys (never persisted). Falls back
 * to a per-process random salt when CONTACT_IP_SALT is unset, so routing
 * and demo mutations keep working in unconfigured environments.
 */
export function hashIp(ip: string | null): string | null {
  if (!ip) return null;
  const salt = process.env.CONTACT_IP_SALT || TRANSIENT_SALT;
  return hmac(ip, salt);
}

/**
 * Salted hash suitable for PERSISTING an IP (contact abuse trail).
 *
 * Refuses to fall back to a known/public salt — a 32-bit or unsalted hash
 * is trivially brute-forced back to the raw IP. When CONTACT_IP_SALT is
 * not configured this returns `null` and the caller stores nothing
 * (privacy-preserving degradation) instead of failing the request.
 */
export function hashIpForStorage(ip: string | null): string | null {
  if (!ip) return null;
  const salt = process.env.CONTACT_IP_SALT;
  if (!salt) {
    console.warn(
      "[rate-limit] CONTACT_IP_SALT is not set — storing no IP hash. " +
        "Set CONTACT_IP_SALT in the environment (see .env.example) to keep a durable abuse trail."
    );
    return null;
  }
  return hmac(ip, salt);
}
