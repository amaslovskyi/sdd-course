import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { FastifyInstance } from "fastify";
import type { LinkService } from "../link-service.ts";

const INDEX_HTML_PATH = resolve(process.cwd(), "public", "index.html");

/** Registers static HTML UI routes and short-link redirect routes. */
export function registerWebRoutes(app: FastifyInstance, service: LinkService): void {
  const indexHtml = readFileSync(INDEX_HTML_PATH, "utf8");

  app.get("/", async (_request, reply) => {
    return reply.type("text/html; charset=utf-8").send(indexHtml);
  });

  app.get<{ Params: { slug: string } }>("/stats/:slug", async (request, reply) => {
    service.assertLinkExists(request.params.slug);
    return reply.type("text/html; charset=utf-8").send(indexHtml);
  });

  // Disable Fastify's automatic HEAD route so HEAD /:slug does not count a click.
  app.get<{ Params: { slug: string } }>(
    "/:slug",
    { exposeHeadRoute: false },
    async (request, reply) => {
      const targetUrl = service.resolveLinkAndRecordClick(request.params.slug);
      return reply
        .status(302)
        .header("Location", targetUrl)
        .header("Cache-Control", "no-store")
        .send();
    },
  );

  app.head<{ Params: { slug: string } }>("/:slug", async (request, reply) => {
    const targetUrl = service.resolveLinkWithoutClick(request.params.slug);
    return reply
      .status(302)
      .header("Location", targetUrl)
      .header("Cache-Control", "no-store")
      .send();
  });
}
