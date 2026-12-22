import { AppError } from "./errors.ts";

const INVALID_EXPIRY_MESSAGE =
  "expiresAt must be a future UTC instant ending in Z.";

/** UTC instants the API accepts: date, T, time, optional fraction, and a trailing Z. */
const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;

/**
 * Parses optional create-time expiresAt.
 * Omitted, null, empty, or whitespace-only means the link never expires.
 * A provided value must be a UTC instant ending in Z and strictly after now.
 */
export function parseExpiresAt(raw: unknown, now: Date): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw !== "string") {
    throw new AppError(400, "INVALID_EXPIRY", INVALID_EXPIRY_MESSAGE);
  }

  const value = raw.trim();
  if (value === "") {
    return null;
  }
  if (!UTC_INSTANT.test(value)) {
    throw new AppError(400, "INVALID_EXPIRY", INVALID_EXPIRY_MESSAGE);
  }

  const parsedMs = Date.parse(value);
  if (Number.isNaN(parsedMs)) {
    throw new AppError(400, "INVALID_EXPIRY", INVALID_EXPIRY_MESSAGE);
  }

  // Canonicalize so stored values compare as the same UTC instant.
  const canonical = new Date(parsedMs).toISOString();
  // Reject calendar overflow such as 2026-02-30, which Date would roll forward.
  if (canonical.slice(0, 10) !== value.slice(0, 10)) {
    throw new AppError(400, "INVALID_EXPIRY", INVALID_EXPIRY_MESSAGE);
  }
  if (parsedMs <= now.getTime()) {
    throw new AppError(400, "INVALID_EXPIRY", INVALID_EXPIRY_MESSAGE);
  }
  return canonical;
}

/** A stored expiry is expired when now is at or after that UTC instant. */
export function isExpired(expiresAt: string | null, now: Date): boolean {
  if (expiresAt === null) {
    return false;
  }
  return now.getTime() >= Date.parse(expiresAt);
}
