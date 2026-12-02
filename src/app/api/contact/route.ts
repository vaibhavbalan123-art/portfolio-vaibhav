import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { clientIp, hashIp, hashIpForStorage, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/contact — contact form endpoint.
 *
 * Contract (matched by the portfolio form, which shows its success toast
 * only for HTTP 201):
 *   201 {ok:true, delivered:boolean}     message accepted and stored;
 *                                        delivered=true ONLY if the owner
 *                                        notification email was actually sent
 *   400 {error}                          malformed JSON or invalid fields
 *   429 {error} + Retry-After header     rate limit exceeded
 *   500 {error}                          persistence failed (no false success)
 *
 * Protections:
 *   - server-side validation of name / email / message (lengths + format)
 *   - honeypot field "website": filled submissions are silently dropped
 *     (bots get the same 201 as real visitors; nothing is stored)
 *   - per-IP sliding-window rate limit (5 messages / 10 min)
 *   - durable storage: Prisma `ContactMessage` (SQLite); success is ONLY
 *     returned after the row commit succeeds. No plaintext file copies are
 *     written — the database is the single durable store (PII minimization).
 *   - IP addresses are stored only as an HMAC-SHA256 keyed with
 *     CONTACT_IP_SALT (see .env.example); when the salt is not configured
 *     no IP hash is stored and the message is still accepted.
 *
 * Email delivery (optional, env-configured):
 *   RESEND_API_KEY + CONTACT_NOTIFY_EMAIL  → owner notification via Resend
 *   CONTACT_FROM_EMAIL (optional)          → "from" address, defaults to the
 *                                            onboarding@resend.dev sandbox
 * When unconfigured, messages are stored + logged and the API responds with
 * delivered:false so the UI can show an honest confirmation with the direct
 * mailto address instead of promising an email that was never sent.
 * No credentials are ever exposed to the frontend.
 */

const NAME_MIN = 2;
const NAME_MAX = 80;
const EMAIL_MAX = 120;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 2000;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60_000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

const OWNER_EMAIL = "vaibhavbalan137@gmail.com";

/** Best-effort owner notification through Resend's REST API. */
async function notifyOwner(
  name: string,
  email: string,
  message: string
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_NOTIFY_EMAIL || OWNER_EMAIL;
  if (!apiKey) return false; // provider not configured — honest "stored only"

  const from = process.env.CONTACT_FROM_EMAIL || "Portfolio Contact <onboarding@resend.dev>";
  const safe = (v: string) => v.replace(/[\r\n<>]/g, " ").slice(0, 300);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: `Portfolio contact: ${safe(name)}`,
        text:
          `New contact form message from the portfolio:\n\n` +
          `Name: ${safe(name)}\nEmail: ${safe(email)}\n\n${message.slice(0, 2000)}\n`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch (err) {
    // Never fail the request because the notification failed — the message
    // is already durably stored.
    console.error("[api/contact] owner notification failed:", err);
    return false;
  }
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const honeypot = String(body.website ?? "").trim();

  // Honeypot: real users never fill the hidden "website" input. Pretend
  // success so bots do not learn anything, but store nothing.
  if (honeypot) {
    return NextResponse.json({ ok: true, delivered: false }, { status: 201 });
  }

  // L-5: typeof guards (after the honeypot check). String(body.x ?? "")
  // coerced objects/arrays to "[object Object]", which sailed through
  // validation and was persisted. name/email/message MUST be JSON strings;
  // anything else is reported with the same per-field error shape the form
  // already renders. (body.website above stays deliberately as-is: any
  // non-empty coercion still counts as a filled honeypot.)
  const fields: Record<string, string> = {};
  if (typeof body.name !== "string") {
    fields.name = "Name must be text.";
  }
  if (typeof body.email !== "string") {
    fields.email = "Please enter a valid email address.";
  }
  if (typeof body.message !== "string") {
    fields.message = `Message must be ${MESSAGE_MIN}\u2013${MESSAGE_MAX} characters.`;
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  // Server-side validation (non-string fields were already flagged above;
  // the length/format checks below only see real strings).
  if (name.length < NAME_MIN || name.length > NAME_MAX) {
    fields.name = `Name must be ${NAME_MIN}\u2013${NAME_MAX} characters.`;
  }
  if (!email || email.length > EMAIL_MAX || !EMAIL_RE.test(email)) {
    fields.email = "Please enter a valid email address.";
  }
  if (message.length < MESSAGE_MIN || message.length > MESSAGE_MAX) {
    fields.message = `Message must be ${MESSAGE_MIN}\u2013${MESSAGE_MAX} characters.`;
  }
  if (Object.keys(fields).length > 0) {
    return NextResponse.json(
      { error: "Please correct the highlighted fields.", fields },
      { status: 400 }
    );
  }

  // Rate limit per client IP.
  const ip = clientIp(req);
  const rl = rateLimit(`contact:${hashIp(ip) ?? ip ?? "unknown"}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many messages sent. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  // Persisted IP trail: HMAC-SHA256 keyed with CONTACT_IP_SALT. When the
  // salt is not configured the hash is omitted (null) — privacy-preserving
  // degradation instead of refusing to store the message.
  const ipHash = hashIpForStorage(ip);

  // Durable storage — success is never reported unless this commit succeeds.
  try {
    await db.contactMessage.create({
      data: {
        name,
        email,
        message,
        ipHash,
        userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
    });
  } catch (err) {
    console.error("[api/contact] failed to persist message:", err);
    return NextResponse.json(
      {
        error:
          `Your message could not be saved. Please try again, or email ${OWNER_EMAIL} directly.`,
      },
      { status: 500 }
    );
  }

  // Owner notification AFTER the durable commit; the response is honest
  // about whether an email was actually sent.
  const delivered = await notifyOwner(name, email, message);

  return NextResponse.json({ ok: true, delivered }, { status: 201 });
}
