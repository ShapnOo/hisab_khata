import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { closeDatabasePool, db } from "../config/database.js";
import { logger } from "../config/logger.js";

async function runMigrations(): Promise<void> {
  const migrationsFolder = path.resolve(process.cwd(), "src/db/migrations");
  logger.info({ migrationsFolder }, "Running database migrations...");
  await migrate(db, { migrationsFolder });
  logger.info("Database migrations applied successfully.");
  await closeDatabasePool();
}

runMigrations().catch(async (err) => {
  logger.error({ err }, "Database migration failed");
  await closeDatabasePool();
  process.exit(1);
});
