/** QA helper — remove rows created during automated QA runs. */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const QA_EMAILS = [
  "tester@example.com",
  "e2e-browser@example.com",
  "rl1@example.com",
  "rl2@example.com",
  "rl3@example.com",
  "rl4@example.com",
  // used by scripts/check-routes.mjs (contact rate-limit + persistence test);
  // kept in sync so a crashed check-routes run can always be cleaned up
  "qa-routes-test@example.com",
];

async function main() {
  const res = await db.contactMessage.deleteMany({
    where: { email: { in: QA_EMAILS } },
  });
  console.log("deleted QA contact rows:", res.count);
  console.log("remaining contact rows:", await db.contactMessage.count());
  console.log("remaining ops events:", await db.lastmileOpsEvent.count());
}

main().finally(() => db.$disconnect());
