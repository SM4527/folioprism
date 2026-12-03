import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { SAMPLE_COVERAGE_THRESHOLD, SAMPLE_DRIFT_RULES, SAMPLE_HOLDINGS } from "./sample-data";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

/** The drift settings row marks the sample rules as seeded; rules are added only when the row is new and the sample is on. */
async function seedDrift() {
  if (await prisma.driftSettings.findUnique({ where: { id: 1 } })) return;
  const sample = process.env.SEED_SAMPLE !== 'off';
  await prisma.driftSettings.create({ data: { id: 1, ...(sample && { coverageThreshold: SAMPLE_COVERAGE_THRESHOLD }) } });
  if (!sample) return;
  await prisma.driftRule.createMany({ data: SAMPLE_DRIFT_RULES.map((r) => ({ ...r })) });
  console.log("Seed: inserted sample drift rules");
}

/** Ensure the default portfolio exists; insert the sample only into an empty holdings table. */
async function main() {
  await prisma.portfolio.upsert({
    where: { id: 1 },
    create: { id: 1, name: "My Portfolio", benchmarkTicker: "SPY" },
    update: {},
  });
  await seedDrift();
  if (process.env.SEED_SAMPLE === 'off') {
    console.log('Seed: SEED_SAMPLE=off, skipped sample');
    return;
  }
  if ((await prisma.portfolioHolding.count()) > 0) {
    console.log("Seed: holdings present, skipped sample");
    return;
  }
  await prisma.portfolioHolding.createMany({
    data: SAMPLE_HOLDINGS.map((h) => ({ ...h, portfolioId: 1 })),
  });
  console.log("Seed: inserted sample holdings");
}

main().finally(() => prisma.$disconnect());
