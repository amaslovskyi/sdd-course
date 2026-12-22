import Fastify, { type FastifyError, type FastifyInstance, type FastifyReply } from "fastify";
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

/** HEAD error responses stay empty so clients do not wait for a JSON body. */
function sendError(
  method: string,
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
): unknown {
  if (method === "HEAD") {
    return reply.status(statusCode).send();
  }
  return reply.status(statusCode).send({ code, message });
}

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

  app.setNotFoundHandler((request, reply) => {
    return sendError(request.method, reply, 404, "NOT_FOUND", "Resource not found.");
  });

  app.setErrorHandler((err: FastifyError | Error, request, reply) => {
    if (err instanceof AppError) {
      return sendError(request.method, reply, err.statusCode, err.code, err.message);
    }

    const fastifyErr = err as FastifyError;
    if (fastifyErr.code === "FST_ERR_CTP_BODY_TOO_LARGE" || fastifyErr.statusCode === 413) {
      return sendError(
        request.method,
        reply,
        413,
        "PAYLOAD_TOO_LARGE",
        "Request body exceeds the 16 KB limit.",
      );
    }

    if (
      fastifyErr.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE" ||
      fastifyErr.code === "FST_ERR_CTP_INVALID_JSON_BODY" ||
      fastifyErr.code === "FST_ERR_CTP_EMPTY_JSON_BODY" ||
      fastifyErr.code === "FST_ERR_CTP_INVALID_CONTENT_LENGTH" ||
      fastifyErr.statusCode === 400 ||
      fastifyErr.statusCode === 415
    ) {
      return sendError(
        request.method,
        reply,
        400,
        "INVALID_JSON",
        "Request body must be valid JSON.",
      );
    }

    // Never expose internal error messages, stack traces, or file paths.
    return sendError(request.method, reply, 500, "INTERNAL_ERROR", "Internal server error.");
  });

  return app;
}
