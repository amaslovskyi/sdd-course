// Canonical JSON error codes defined in contracts/http-api.md.
export type ErrorCode =
  | "INVALID_JSON"
  | "INVALID_URL"
  | "SELF_REFERENTIAL_URL"
  | "INVALID_SLUG"
  | "INVALID_EXPIRY"
  | "SLUG_TAKEN"
  | "NOT_FOUND"
  | "GONE"
  | "PAYLOAD_TOO_LARGE"
  | "INTERNAL_ERROR";

// Structured application error mapped to `{ code, message }` JSON responses.
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;

  constructor(statusCode: number, code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}
