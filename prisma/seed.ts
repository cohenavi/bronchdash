import { PrismaClient } from "@prisma/client";
import { seedDemoDatabase } from "../src/lib/seed-data";

const prisma = new PrismaClient();

async function main() {
  const summary = await seedDemoDatabase(prisma);
  console.log("BronchDash demo database seeded successfully:", summary);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
