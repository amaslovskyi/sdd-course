import type { FastifyInstance } from "fastify";
import { AppError } from "../errors.ts";
import type { LinkService } from "../link-service.ts";

/** Registers JSON API routes under /api. */
export function registerApiRoutes(app: FastifyInstance, service: LinkService): void {
  app.post("/api/links", async (request, reply) => {
    const contentType = request.headers["content-type"] ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new AppError(400, "INVALID_JSON", "Content-Type must be application/json.");
    }

    const body = request.body;
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new AppError(400, "INVALID_JSON", "Request body must be a JSON object.");
    }

    const payload = body as Record<string, unknown>;
    const result = service.shortenUrl(payload.url, payload.slug, payload.expiresAt);

    return reply.status(result.created ? 201 : 200).send({
      slug: result.slug,
      originalUrl: result.originalUrl,
      shortUrl: result.shortUrl,
      statsUrl: result.statsUrl,
      createdAt: result.createdAt,
      expiresAt: result.expiresAt,
    });
  });

  app.get<{ Params: { slug: string } }>("/api/links/:slug/stats", async (request, reply) => {
    const stats = service.getLinkStats(request.params.slug);
    return reply.status(200).send(stats);
  });
}
