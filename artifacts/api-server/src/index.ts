import app from "./app";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});

server.on("error", (err) => {
  logger.error({ err }, "HTTP server error");
  process.exit(1);
});

/**
 * Flush the logger before exiting so the fatal record is not lost when the
 * transport is still buffering.
 */
function exitAfterFatal(): void {
  logger.flush?.();
  setTimeout(() => process.exit(1), 100).unref();
  server.close(() => process.exit(1));
}

process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception, shutting down");
  exitAfterFatal();
});

process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "Unhandled promise rejection, shutting down");
  exitAfterFatal();
});
