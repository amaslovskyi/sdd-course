import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LinkDatabase } from "../../src/db.ts";
import { LinkService } from "../../src/link-service.ts";

describe("LinkService slug generation", () => {
  let db: LinkDatabase;

  beforeEach(() => {
    db = new LinkDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });

  function serviceGenerating(...slugs: string[]): LinkService {
    return new LinkService(db, "http://localhost:3000", undefined, () => slugs.shift() ?? "");
  }

  it("skips reserved words in any letter case", () => {
    const service = serviceGenerating("health", "AsSeTs", "okSlug");

    expect(service.shortenUrl("https://example.com/a").slug).toBe("okSlug");
  });

  it("skips a slug already taken by a chosen link", () => {
    db.insertLink("chosen", "https://example.com/a", "2026-12-22T00:00:00.000Z", true);
    const service = serviceGenerating("chosen", "okSlug");

    expect(service.shortenUrl("https://example.com/b").slug).toBe("okSlug");
    expect(db.findBySlug("chosen")?.originalUrl).toBe("https://example.com/a");
  });
});
