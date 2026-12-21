import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import type { FastifyInstance } from "fastify";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { LinkDatabase } from "./db.ts";

export interface ServerHandle {
  app: FastifyInstance;
  close: () => Promise<void>;
}

/**
 * Loads validated config, ensures the SQLite parent directory exists,
 * initializes the database and Fastify app, and starts listening.
 */
export async function startServer(
  env: Record<string, string | undefined> = process.env,
): Promise<ServerHandle> {
  const config = loadConfig(env);
  if (config.dbPath !== ":memory:") {
    mkdirSync(dirname(config.dbPath), { recursive: true });
  }

  const db = new LinkDatabase(config.dbPath);
  const app = createApp({ db, config });

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    db.close();
    throw err;
  }

  console.log(`LinkLite is running at ${config.baseUrl}`);

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;
    await app.close();
    db.close();
  };

  return { app, close };
}

const isMainModule =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const handle = await startServer();
  const shutdown = (): void => {
    void handle.close().finally(() => {
      process.exit(0);
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
