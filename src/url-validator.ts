import { AppError } from "./errors.ts";

const MAX_URL_LENGTH = 2048;
const SLUG_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9-]{1,28}[a-zA-Z0-9]$/;
const SLUG_FORMAT_MESSAGE =
  "Slug must be 3 to 30 letters, digits or dashes, and must not start or end with a dash.";
const RESERVED_SLUGS = new Set(["api", "stats", "admin", "health", "login", "static", "assets"]);

/**
 * Validates and normalizes a submitted URL against data-model.md rules.
 * Rejects self-referential URLs pointing to the configured BASE_URL host.
 */
export function validateAndNormalizeUrl(raw: unknown, baseUrl: string): string {
  if (typeof raw !== "string") {
    throw new AppError(400, "INVALID_URL", "A valid http:// or https:// URL string is required.");
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new AppError(400, "INVALID_URL", "URL must not be empty.");
  }
  if (trimmed.length > MAX_URL_LENGTH) {
    throw new AppError(400, "INVALID_URL", `URL must not exceed ${MAX_URL_LENGTH} characters.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(400, "INVALID_URL", "URL is malformed.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError(400, "INVALID_URL", "URL must use the http:// or https:// scheme.");
  }
  if (!parsed.hostname) {
    throw new AppError(400, "INVALID_URL", "URL must include a valid host.");
  }

  // Compare against configured BASE_URL host only (never request Host headers).
  const baseHost = new URL(baseUrl).host.toLowerCase();
  if (parsed.host.toLowerCase() === baseHost) {
    throw new AppError(
      400,
      "SELF_REFERENTIAL_URL",
      "URL must not point to this shortener's own host.",
    );
  }

  return parsed.href;
}

/** Returns true when slug has the format shared by generated and chosen slugs. */
export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

/** Throws 400 INVALID_SLUG when slug format is invalid. */
export function assertValidSlug(slug: string): void {
  if (!isValidSlug(slug)) {
    throw new AppError(400, "INVALID_SLUG", SLUG_FORMAT_MESSAGE);
  }
}

/** Returns true for words no link may use as a slug, in any letter case. */
export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}

/**
 * Validates the optional slug of a new link. Returns null when none was chosen.
 * Reserved words are refused only here, so older links keep resolving.
 */
export function parseChosenSlug(raw: unknown): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw !== "string") {
    throw new AppError(400, "INVALID_SLUG", SLUG_FORMAT_MESSAGE);
  }
  const slug = raw.trim();
  if (slug === "") {
    return null;
  }
  assertValidSlug(slug);
  if (isReservedSlug(slug)) {
    throw new AppError(400, "INVALID_SLUG", "This slug is not available.");
  }
  return slug;
}
