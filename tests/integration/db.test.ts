import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LinkDatabase } from "../../src/db.ts";

describe("LinkDatabase", () => {
  let db: LinkDatabase;

  beforeEach(() => {
    db = new LinkDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });

  it("inserts and retrieves links with case-sensitive slug lookup", () => {
    db.insertLink("AbC123", "https://example.com/upper", "2026-12-21T00:00:00.000Z");
    db.insertLink("abc123", "https://example.com/lower", "2026-12-21T00:00:01.000Z");

    expect(db.findBySlug("AbC123")?.originalUrl).toBe("https://example.com/upper");
    expect(db.findBySlug("abc123")?.originalUrl).toBe("https://example.com/lower");
    expect(db.findBySlug("ABC123")).toBeNull();
  });

  it("allows several chosen links for one URL but only one generated link", () => {
    const url = "https://example.com/many";
    db.insertLink("first-one", url, "2026-12-21T00:00:00.000Z", true);
    db.insertLink("second-one", url, "2026-12-21T00:00:01.000Z", true);
    expect(db.findGeneratedByUrl(url)).toBeNull();

    db.insertLink("aB3xY9", url, "2026-12-21T00:00:02.000Z");
    expect(db.findGeneratedByUrl(url)?.slug).toBe("aB3xY9");
    expect(() => db.insertLink("Zz99Yy", url, "2026-12-21T00:00:03.000Z")).toThrow(/UNIQUE/);
  });

  it("enforces one generated link per original_url for deduplication", () => {
    db.insertLink("aB3xY9", "https://example.com/docs", "2026-12-21T00:00:00.000Z");
    expect(db.findGeneratedByUrl("https://example.com/docs")?.slug).toBe("aB3xY9");
    expect(() =>
      db.insertLink("Zz99Yy", "https://example.com/docs", "2026-12-21T00:00:05.000Z"),
    ).toThrow();
  });

  it("atomically upserts daily_clicks and sums total and range counts", () => {
    db.insertLink("aB3xY9", "https://example.com/docs", "2026-12-01T00:00:00.000Z");
    db.incrementDailyClick("aB3xY9", "2026-12-10");
    db.incrementDailyClick("aB3xY9", "2026-12-20");
    db.incrementDailyClick("aB3xY9", "2026-12-20");
    db.incrementDailyClick("aB3xY9", "2026-12-21");

    expect(db.getTotalClicks("aB3xY9")).toBe(4);
    expect(db.getDailyClicksInRange("aB3xY9", "2026-12-15", "2026-12-21")).toEqual([
      { day: "2026-12-20", count: 2 },
      { day: "2026-12-21", count: 1 },
    ]);
  });
});
