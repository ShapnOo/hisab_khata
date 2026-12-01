import { lt } from "drizzle-orm";
import { createApp } from "./app.js";
import { closeDatabasePool, db } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { idempotencyKeys, revokedAccessTokens, sessions } from "./db/schema/index.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      swaggerEnabled: env.ENABLE_SWAGGER,
    },
    `${env.APP_NAME} listening on http://localhost:${env.PORT}`,
  );
});

const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
const cleanupTimer = setInterval(async () => {
  const now = new Date();
  try {
    await Promise.all([
      db.delete(idempotencyKeys).where(lt(idempotencyKeys.expiresAt, now)),
      db.delete(revokedAccessTokens).where(lt(revokedAccessTokens.expiresAt, now)),
      db.delete(sessions).where(lt(sessions.expiresAt, now)),
    ]);
  } catch (err) {
    logger.warn({ err }, "Expired auth/idempotency cleanup failed");
  }
}, CLEANUP_INTERVAL_MS);
cleanupTimer.unref();

let isShuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  clearInterval(cleanupTimer);
  logger.info({ signal }, "Shutting down gracefully");
  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr }, "Error closing HTTP server");
    }
    await closeDatabasePool();
    process.exit(closeErr ? 1 : 0);
  });
  server.closeIdleConnections?.();

  setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    server.closeAllConnections?.();
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGINT", () => {
  void gracefulShutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void gracefulShutdown("SIGTERM");
});
