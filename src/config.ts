export interface AppConfig {
  port: number;
  host: string;
  dbPath: string;
  baseUrl: string;
}

/**
 * Loads and validates runtime configuration from environment variables.
 * BASE_URL defaults to http://localhost:<PORT> and is never derived from request headers.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const port = parsePort(env.PORT);
  const host = parseNonEmpty(env.HOST, "127.0.0.1", "HOST");
  const dbPath = parseNonEmpty(env.DB_PATH, "./data/linklite.sqlite", "DB_PATH");
  const baseUrl = parseBaseUrl(env.BASE_URL, port);

  return { port, host, dbPath, baseUrl };
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") {
    return 3000;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  const port = Number(trimmed);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  return port;
}

function parseNonEmpty(raw: string | undefined, fallback: string, name: string): string {
  if (raw === undefined) {
    return fallback;
  }
  const trimmed = raw.trim();
  if (trimmed === "") {
    throw new Error(`${name} must not be empty.`);
  }
  return trimmed;
}

function parseBaseUrl(raw: string | undefined, port: number): string {
  if (raw === undefined || raw.trim() === "") {
    return `http://localhost:${port}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error("BASE_URL must be a valid http:// or https:// URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("BASE_URL must use http:// or https://.");
  }
  // Strip trailing slash so `${baseUrl}/${slug}` stays clean.
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}
