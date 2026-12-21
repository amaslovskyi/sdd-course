import { describe, expect, it } from "vitest";
import { AppError } from "../../src/errors.ts";
import { assertValidSlug, isValidSlug, validateAndNormalizeUrl } from "../../src/url-validator.ts";

const BASE_URL = "http://localhost:3000";

describe("validateAndNormalizeUrl", () => {
  it("accepts valid http and https URLs and applies standard normalization", () => {
    expect(validateAndNormalizeUrl("  HTTPS://EXAMPLE.COM  ", BASE_URL)).toBe(
      "https://example.com/",
    );
    expect(validateAndNormalizeUrl("http://Example.COM:80/Path?a=1#frag", BASE_URL)).toBe(
      "http://example.com/Path?a=1#frag",
    );
  });

  it("rejects empty, non-string, or overly long URLs with INVALID_URL", () => {
    for (const bad of ["", "   ", null, 123, `https://example.com/${"a".repeat(2040)}`]) {
      expect(() => validateAndNormalizeUrl(bad, BASE_URL)).toThrowError(AppError);
      try {
        validateAndNormalizeUrl(bad, BASE_URL);
      } catch (err) {
        expect((err as AppError).code).toBe("INVALID_URL");
        expect((err as AppError).statusCode).toBe(400);
      }
    }
  });

  it("rejects unsupported schemes and malformed URLs with INVALID_URL", () => {
    for (const bad of ["javascript:alert(1)", "ftp://example.com", "data:text/plain,hi", "not a url"]) {
      try {
        validateAndNormalizeUrl(bad, BASE_URL);
        expect.unreachable(`Expected rejection for ${bad}`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe("INVALID_URL");
      }
    }
  });

  it("rejects self-referential URLs matching BASE_URL host case-insensitively", () => {
    try {
      validateAndNormalizeUrl("HTTP://LOCALHOST:3000/abc123", BASE_URL);
      expect.unreachable("Expected SELF_REFERENTIAL_URL");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).code).toBe("SELF_REFERENTIAL_URL");
      expect((err as AppError).statusCode).toBe(400);
    }

    // Default port normalization: https://sho.rt:443 matches https://sho.rt
    try {
      validateAndNormalizeUrl("https://sho.rt:443/x", "https://sho.rt");
      expect.unreachable("Expected SELF_REFERENTIAL_URL");
    } catch (err) {
      expect((err as AppError).code).toBe("SELF_REFERENTIAL_URL");
    }

    // Different port is NOT self-referential
    expect(validateAndNormalizeUrl("http://localhost:4000/page", BASE_URL)).toBe(
      "http://localhost:4000/page",
    );
  });
});

describe("slug validation", () => {
  it("accepts case-sensitive 6-character alphanumeric slugs", () => {
    expect(isValidSlug("aB3xY9")).toBe(true);
    expect(() => assertValidSlug("aB3xY9")).not.toThrow();
  });

  it("rejects malformed slugs with INVALID_SLUG", () => {
    for (const bad of ["", "abc", "abc1234", "ab_123", "ab-123"]) {
      expect(isValidSlug(bad)).toBe(false);
      try {
        assertValidSlug(bad);
        expect.unreachable(`Expected INVALID_SLUG for ${bad}`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe("INVALID_SLUG");
        expect((err as AppError).statusCode).toBe(400);
      }
    }
  });
});
