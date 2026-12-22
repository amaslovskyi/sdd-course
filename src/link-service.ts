import type { LinkDatabase, LinkRecord } from "./db.ts";
import { AppError } from "./errors.ts";
import { generateSlug } from "./slug.ts";
import {
  assertValidSlug,
  isReservedSlug,
  isValidSlug,
  parseChosenSlug,
  validateAndNormalizeUrl,
} from "./url-validator.ts";

export interface ShortenResult {
  created: boolean;
  slug: string;
  originalUrl: string;
  shortUrl: string;
  statsUrl: string;
  createdAt: string;
}

export interface DailyClickStat {
  date: string;
  clicks: number;
}

export interface LinkStatsResult {
  slug: string;
  originalUrl: string;
  shortUrl: string;
  statsUrl: string;
  createdAt: string;
  totalClicks: number;
  last7Days: DailyClickStat[];
}

const MAX_SLUG_RETRIES = 10;

/**
 * Coordinates LinkLite URL shortening (generated or chosen slugs), deduplication, click recording, and stats.
 * Always derives shortUrl and statsUrl from configured baseUrl (never Host headers).
 */
export class LinkService {
  private readonly db: LinkDatabase;
  private readonly baseUrl: string;
  private readonly now: () => Date;

  private readonly generate: () => string;

  constructor(
    db: LinkDatabase,
    baseUrl: string,
    now: () => Date = () => new Date(),
    generate: () => string = generateSlug,
  ) {
    this.db = db;
    this.baseUrl = baseUrl;
    this.now = now;
    this.generate = generate;
  }

  shortenUrl(rawUrl: unknown, rawSlug?: unknown): ShortenResult {
    const normalizedUrl = validateAndNormalizeUrl(rawUrl, this.baseUrl);
    const chosenSlug = parseChosenSlug(rawSlug);
    if (chosenSlug !== null) {
      return this.createChosenLink(chosenSlug, normalizedUrl);
    }

    // Return existing short link immediately if this normalized URL already exists.
    const existing = this.db.findGeneratedByUrl(normalizedUrl);
    if (existing) {
      return this.toShortenResult(existing, false);
    }

    const createdAt = this.now().toISOString();

    for (let attempt = 0; attempt < MAX_SLUG_RETRIES; attempt += 1) {
      const slug = this.generate();
      if (isReservedSlug(slug)) {
        continue;
      }
      try {
        this.db.insertLink(slug, normalizedUrl, createdAt);
        return this.toShortenResult({ slug, originalUrl: normalizedUrl, createdAt }, true);
      } catch (err) {
        // Concurrent duplicate submission: re-read and return the winner's link.
        const raceWinner = this.db.findGeneratedByUrl(normalizedUrl);
        if (raceWinner) {
          return this.toShortenResult(raceWinner, false);
        }

        // Only retry if the primary key (slug) collided; rethrow unexpected DB errors.
        if (!isSqliteConstraintError(err)) {
          throw err;
        }
      }
    }

    throw new AppError(500, "INTERNAL_ERROR", "Unable to allocate a unique slug.");
  }

  /** Creates a link under the visitor's slug, or returns it if it already points to this URL. */
  private createChosenLink(slug: string, originalUrl: string): ShortenResult {
    const existing = this.db.findBySlug(slug);
    if (existing) {
      return this.reuseChosenSlug(existing, originalUrl);
    }

    const createdAt = this.now().toISOString();
    try {
      this.db.insertLink(slug, originalUrl, createdAt, true);
    } catch (err) {
      // Another writer may have taken the slug since the lookup above.
      const winner = this.db.findBySlug(slug);
      if (winner) {
        return this.reuseChosenSlug(winner, originalUrl);
      }
      throw err;
    }
    return this.toShortenResult({ slug, originalUrl, createdAt }, true);
  }

  private reuseChosenSlug(record: LinkRecord, originalUrl: string): ShortenResult {
    if (record.originalUrl !== originalUrl) {
      throw new AppError(409, "SLUG_TAKEN", "This slug is already taken.");
    }
    return this.toShortenResult(record, false);
  }

  /** Resolves a slug for GET /:slug and increments today's UTC click count. */
  resolveLinkAndRecordClick(slug: string): string {
    const originalUrl = this.resolveLinkWithoutClick(slug);
    const todayUtc = this.now().toISOString().slice(0, 10);
    this.db.incrementDailyClick(slug, todayUtc);
    return originalUrl;
  }

  /** Resolves a slug without incrementing clicks (used by HEAD /:slug). */
  resolveLinkWithoutClick(slug: string): string {
    if (!isValidSlug(slug)) {
      throw new AppError(404, "NOT_FOUND", "Short link not found.");
    }
    const record = this.db.findBySlug(slug);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Short link not found.");
    }
    return record.originalUrl;
  }

  /** Verifies slug format and existence for stats routes (400 INVALID_SLUG or 404 NOT_FOUND). */
  assertLinkExists(slug: string): LinkRecord {
    assertValidSlug(slug);
    const record = this.db.findBySlug(slug);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Short link not found.");
    }
    return record;
  }

  /** Returns all-time total clicks and the 7-day chronological UTC click breakdown. */
  getLinkStats(slug: string): LinkStatsResult {
    const record = this.assertLinkExists(slug);
    const totalClicks = this.db.getTotalClicks(slug);

    const days = buildLast7UtcDays(this.now());
    const rows = this.db.getDailyClicksInRange(slug, days[0], days[days.length - 1]);
    const countsByDay = new Map<string, number>();
    for (const row of rows) {
      countsByDay.set(row.day, row.count);
    }

    return {
      slug: record.slug,
      originalUrl: record.originalUrl,
      shortUrl: `${this.baseUrl}/${record.slug}`,
      statsUrl: `${this.baseUrl}/stats/${record.slug}`,
      createdAt: record.createdAt,
      totalClicks,
      last7Days: days.map((date) => ({
        date,
        clicks: countsByDay.get(date) ?? 0,
      })),
    };
  }

  private toShortenResult(record: LinkRecord, created: boolean): ShortenResult {
    return {
      created,
      slug: record.slug,
      originalUrl: record.originalUrl,
      shortUrl: `${this.baseUrl}/${record.slug}`,
      statsUrl: `${this.baseUrl}/stats/${record.slug}`,
      createdAt: record.createdAt,
    };
  }
}

function buildLast7UtcDays(now: Date): string[] {
  const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days: string[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayDate = new Date(todayUtcMs - offset * 86_400_000);
    days.push(dayDate.toISOString().slice(0, 10));
  }
  return days;
}

function isSqliteConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const msg = err.message.toUpperCase();
  return msg.includes("UNIQUE") || msg.includes("PRIMARY KEY") || msg.includes("CONSTRAINT");
}
