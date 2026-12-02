/** QA helper — list persisted lastmile ops events. */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const evs = await db.lastmileOpsEvent.findMany({ orderBy: { createdAt: "asc" } });
  for (const e of evs) console.log(e.orderId, e.action, e.riderId ?? e.newStatus ?? "", e.sessionId?.slice(0, 8));
}
main().finally(() => db.$disconnect());
