import type { ErrorRequestHandler, RequestHandler } from "express";
import { logger } from "../lib/logger";

const isProduction = process.env["NODE_ENV"] === "production";

/**
 * Error carrying an HTTP status code, so route handlers can reject a request
 * with a specific status instead of an opaque 500.
 */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "HttpError";
    this.status = status;
  }
}

function statusOf(err: unknown): number {
  if (err instanceof HttpError) {
    return err.status;
  }

  if (typeof err === "object" && err !== null) {
    const candidate =
      (err as { status?: unknown; statusCode?: unknown }).status ??
      (err as { statusCode?: unknown }).statusCode;
    if (typeof candidate === "number" && candidate >= 400 && candidate <= 599) {
      return candidate;
    }
  }

  return 500;
}

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      message: `Route not found: ${req.method} ${req.path}`,
      status: 404,
    },
  });
};

/**
 * Terminal error handler: every failure gets logged with its stack and turned
 * into a JSON body, instead of Express' default HTML response.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  const status = statusOf(err);
  const log = req.log ?? logger;

  if (status >= 500) {
    log.error({ err }, "Unhandled error while processing request");
  } else {
    log.warn({ err, status }, "Request failed");
  }

  if (res.headersSent) {
    // Response already streaming: nothing left to do but let Express destroy it.
    next(err);
    return;
  }

  const exposeMessage = status < 500 || !isProduction;
  const message =
    exposeMessage && err instanceof Error
      ? err.message
      : "Internal Server Error";

  res.status(status).json({
    error: {
      message,
      status,
      ...(isProduction || !(err instanceof Error) ? {} : { stack: err.stack }),
    },
  });
};
