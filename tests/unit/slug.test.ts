import { describe, expect, it } from "vitest";
import { generateSlug } from "../../src/slug.ts";

describe("generateSlug", () => {
  it("generates 6-character alphanumeric slugs", () => {
    for (let i = 0; i < 50; i += 1) {
      const slug = generateSlug();
      expect(slug).toMatch(/^[a-zA-Z0-9]{6}$/);
    }
  });

  it("produces distinct slugs across a batch", () => {
    const slugs = new Set(Array.from({ length: 100 }, () => generateSlug()));
    expect(slugs.size).toBe(100);
  });
});
