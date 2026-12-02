/**
 * QA helper — one-off database inspection for rigorous testing.
 * Usage: bun scripts/qa-db-check.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const rows = await db.contactMessage.findMany({ orderBy: { id: "desc" }, take: 6 });
  for (const r of rows) {
    console.log(
      JSON.stringify({
        id: r.id,
        name: r.name,
        email: r.email,
        ipHash: r.ipHash ? r.ipHash.slice(0, 12) + "..." : null,
        len: r.message.length,
      })
    );
  }
  const bots = await db.contactMessage.count({ where: { name: "Bot" } });
  console.log("honeypot rows stored:", bots);
  const ops = await db.lastmileOpsEvent.count();
  console.log("lastmile ops events:", ops);
}

main().finally(() => db.$disconnect());
