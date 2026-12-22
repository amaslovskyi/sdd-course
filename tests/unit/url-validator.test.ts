import { describe, expect, it } from "vitest";
import { AppError } from "../../src/errors.ts";
import {
  assertValidSlug,
  isValidSlug,
  parseChosenSlug,
  validateAndNormalizeUrl,
} from "../../src/url-validator.ts";

const FORMAT_MESSAGE =
  "Slug must be 3 to 30 letters, digits or dashes, and must not start or end with a dash.";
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

  it("accepts 3 to 30 letters, digits and inner dashes", () => {
    for (const good of ["abc", "ab-123", "a--b", "a".repeat(30)]) {
      expect(isValidSlug(good)).toBe(true);
    }
  });

  it("states the current format when a slug is malformed", () => {
    expect(() => assertValidSlug("ab")).toThrow(FORMAT_MESSAGE);
  });

  it("rejects malformed slugs with INVALID_SLUG", () => {
    for (const bad of ["", "ab", "a".repeat(31), "ab_123", "-abc", "abc-"]) {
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

describe("parseChosenSlug", () => {
  function refusal(raw: unknown): AppError {
    try {
      parseChosenSlug(raw);
    } catch (err) {
      return err as AppError;
    }
    throw new Error(`Expected a refusal for ${String(raw)}`);
  }

  it("treats missing, null, empty and blank as no slug", () => {
    for (const raw of [undefined, null, "", "   "]) {
      expect(parseChosenSlug(raw)).toBeNull();
    }
  });

  it("trims and returns an acceptable slug", () => {
    expect(parseChosenSlug("  Spring-Sale ")).toBe("Spring-Sale");
    expect(parseChosenSlug("api-docs")).toBe("api-docs");
    expect(parseChosenSlug("my-stats")).toBe("my-stats");
  });

  it("rejects non-text and badly formed values", () => {
    for (const raw of [42, ["abc"], { slug: "abc" }, true, "ab", "a b c", "-bad", "bad-"]) {
      expect(refusal(raw)).toMatchObject({
        statusCode: 400,
        code: "INVALID_SLUG",
        message: FORMAT_MESSAGE,
      });
    }
  });

  it("rejects every reserved word in any letter case", () => {
    for (const word of ["api", "stats", "admin", "health", "login", "static", "assets"]) {
      for (const raw of [word, word.toUpperCase()]) {
        expect(refusal(raw)).toMatchObject({
          code: "INVALID_SLUG",
          message: "This slug is not available.",
        });
      }
    }
  });
});
