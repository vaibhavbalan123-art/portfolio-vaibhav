#!/usr/bin/env node
/**
 * rectify-phase1.mjs — the guarded patch pattern for visible-text changes.
 *
 * Rule it enforces: any visible-text change must be applied IDENTICALLY to
 * `public/index-mirror.html` AND every compiled chunk under
 * `public/assets/static/chunks/` that contains the string — otherwise the
 * prebuilt mirror and the hydrated React tree disagree and React throws a
 * hydration mismatch. This tool patches every text surface in one guarded
 * pass, never uses regex, and refuses to write unless the expected match
 * count matches.
 *
 * Usage:
 *   # apply an exact replacement everywhere it occurs
 *   node scripts/rectify-phase1.mjs --find "old text" --replace "new text" [--expect 4]
 *
 *   # verify only (CI gate): exit 0 when the old string is fully retired
 *   node scripts/rectify-phase1.mjs --check --find "old text"
 *
 *   # preview without writing
 *   node scripts/rectify-phase1.mjs --find "old" --replace "new" --dry-run
 *
 * Guards:
 *   - exact bytes only (no regex, no case folding)
 *   - --expect N aborts BEFORE any write when the live match count differs
 *   - post-write re-scan must show zero residue, or the run fails
 *   - binary files (pdf/png/db/ico/woff...) are never touched
 */

import { readdirSync, statSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

// Text surfaces, in patch order. The mirror and the chunks are the critical
// pair; src/scripts/README are kept in sync so `npm run check` stays green.
const SURFACES = [
  "public/index-mirror.html",
  "public/assets/static/chunks",
  "public/assets/static",
  "src",
  "scripts",
  "public/manifest.webmanifest",
  "public/robots.txt",
  "README.md",
];

const TEXT_EXTS = new Set([
  ".html", ".js", ".css", ".ts", ".tsx", ".jsx", ".json", ".md",
  ".mjs", ".webmanifest", ".txt", ".svg", ".py",
]);

function parseArgs(argv) {
  const args = { expect: null, check: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--find") args.find = argv[++i];
    else if (a === "--replace") args.replace = argv[++i];
    else if (a === "--expect") args.expect = Number(argv[++i]);
    else if (a === "--check") args.check = true;
    else if (a === "--dry-run") args.dryRun = true;
    else if (a === "--help" || a === "-h") args.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return args;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (TEXT_EXTS.has(extname(p).toLowerCase())) out.push(p);
  }
  return out;
}

function collectTargets() {
  const seen = new Set();
  const targets = [];
  for (const entry of SURFACES) {
    const p = join(ROOT, entry);
    const files = statSync(p).isDirectory() ? walk(p) : [p];
    for (const f of files) {
      if (!seen.has(f)) {
        seen.add(f);
        targets.push(f);
      }
    }
  }
  return targets;
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    count++;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.find) {
    console.log(
      'Usage: node scripts/rectify-phase1.mjs --find "old" [--replace "new"] [--expect N] [--check] [--dry-run]'
    );
    process.exit(args.help ? 0 : 1);
  }
  if (!args.check && (args.replace === undefined || args.find === args.replace)) {
    console.error("refusing: --replace is required and must differ from --find");
    process.exit(1);
  }

  const targets = collectTargets();
  const hits = [];
  let total = 0;
  for (const file of targets) {
    const rel = relative(ROOT, file);
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue; // unreadable / binary — skip silently
    }
    const n = countOccurrences(text, args.find);
    if (n > 0) {
      hits.push({ rel, file, n });
      total += n;
    }
  }

  if (args.expect !== null && total !== args.expect) {
    console.error(
      `GUARD FAILED: expected ${args.expect} occurrence(s) of ${JSON.stringify(args.find)}, found ${total}`
    );
    hits.forEach((h) => console.error(`  ${h.n}x  ${h.rel}`));
    process.exit(1);
  }

  if (args.check) {
    if (total === 0) {
      console.log(`check ok: "${args.find}" fully retired from all surfaces`);
      process.exit(0);
    }
    console.error(`check FAILED: ${total} residual occurrence(s) of "${args.find}"`);
    hits.forEach((h) => console.error(`  ${h.n}x  ${h.rel}`));
    process.exit(1);
  }

  if (hits.length === 0) {
    console.log(`nothing to do: "${args.find}" not found on any surface`);
    process.exit(0);
  }

  console.log(`patching ${total} occurrence(s) across ${hits.length} file(s):`);
  for (const h of hits) {
    const text = readFileSync(h.file, "utf8");
    const replaced = text.split(args.find).join(args.replace);
    if (!args.dryRun) writeFileSync(h.file, replaced, "utf8");
    console.log(`  ${h.n}x  ${h.rel}`);
  }
  if (args.dryRun) {
    console.log("dry-run: no files written");
    process.exit(0);
  }

  // Post-write verification: residue must be zero everywhere.
  let residue = 0;
  for (const h of hits) {
    const n = countOccurrences(readFileSync(h.file, "utf8"), args.find);
    if (n > 0) {
      console.error(`RESIDUE: ${n}x in ${h.rel}`);
      residue += n;
    }
  }
  if (residue > 0) {
    console.error("FAILED: residual occurrences remain — restore from backup and retry");
    process.exit(1);
  }
  console.log("verify ok: zero residue on all surfaces");
}

main();
