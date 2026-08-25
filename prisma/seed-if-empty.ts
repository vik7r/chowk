/**
 * Seeds a database that has never been seeded, and does nothing otherwise.
 *
 * This is what makes it safe to put in a deploy hook. `seed.ts` begins by
 * deleting everything, so running it on every deploy would wipe real orders
 * the moment the demo stopped being a demo. The emptiness check is the guard:
 * a database with even one user is left alone, permanently.
 *
 * The child process is spawned rather than imported because `seed.ts` refuses
 * production outright — that refusal is correct, and the override belongs
 * here, where "the database is empty" has actually been established.
 */
import { spawn } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const users = await db.user.count();

  if (users > 0) {
    console.log(`Database already has ${users} users — leaving it alone.`);
    return;
  }

  console.log("Database is empty. Seeding demo data…");

  await new Promise<void>((resolve, reject) => {
    const child = spawn("npx", ["tsx", "prisma/seed.ts"], {
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, ALLOW_PRODUCTION_SEED: "1" },
    });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`Seed exited with ${code}`)),
    );
    child.on("error", reject);
  });
}

main()
  .catch((error) => {
    console.error("Seed check failed:", error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
