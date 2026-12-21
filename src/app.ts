import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import type { AppConfig } from "./config.ts";
import type { LinkDatabase } from "./db.ts";
import { AppError } from "./errors.ts";
import { LinkService } from "./link-service.ts";
import { registerApiRoutes } from "./routes/api.ts";
import { registerWebRoutes } from "./routes/web.ts";

export interface AppDependencies {
  db: LinkDatabase;
  config: AppConfig;
  now?: () => Date;
}

const MAX_BODY_BYTES = 16384; // 16 KB request body limit per contracts/http-api.md

/**
 * Builds the Fastify application with strict JSON `{ code, message }` error
 * and not-found handlers and a 16 KB body limit.
 */
export function createApp(deps: AppDependencies): FastifyInstance {
  const service = new LinkService(deps.db, deps.config.baseUrl, deps.now);

  const app = Fastify({
    bodyLimit: MAX_BODY_BYTES,
    logger: false,
  });

  registerApiRoutes(app, service);
  registerWebRoutes(app, service);

  app.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({
      code: "NOT_FOUND",
      message: "Resource not found.",
    });
  });

  app.setErrorHandler((err: FastifyError | Error, _request, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({
        code: err.code,
        message: err.message,
      });
    }

    const fastifyErr = err as FastifyError;
    if (fastifyErr.code === "FST_ERR_CTP_BODY_TOO_LARGE" || fastifyErr.statusCode === 413) {
      return reply.status(413).send({
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds the 16 KB limit.",
      });
    }

    if (
      fastifyErr.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE" ||
      fastifyErr.code === "FST_ERR_CTP_INVALID_JSON_BODY" ||
      fastifyErr.code === "FST_ERR_CTP_EMPTY_JSON_BODY" ||
      fastifyErr.code === "FST_ERR_CTP_INVALID_CONTENT_LENGTH" ||
      fastifyErr.statusCode === 400 ||
      fastifyErr.statusCode === 415
    ) {
      return reply.status(400).send({
        code: "INVALID_JSON",
        message: "Request body must be valid JSON.",
      });
    }

    // Never expose internal error messages, stack traces, or file paths.
    return reply.status(500).send({
      code: "INTERNAL_ERROR",
      message: "Internal server error.",
    });
  });

  return app;
}
