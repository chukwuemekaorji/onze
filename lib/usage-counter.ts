/** private usage counts in redis: reports a day and roughly how many teams */

import { createHmac } from 'node:crypto';
import { Redis } from '@upstash/redis';

const DAILY_KEY_TTL_SECONDS = 400 * 24 * 60 * 60;
const REDIS_TIMEOUT_MS = 1500;
const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;

export const ALL_REPORTS_KEY = 'stats:reports:all';
export const ALL_TEAMS_KEY = 'stats:teams:all';

/** days are utc, so the server and npm run stats always agree on them */
export function statsDay(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function dailyReportsKey(day: string): string {
  return `stats:reports:${day}`;
}

export function dailyTeamsKey(day: string): string {
  return `stats:teams:${day}`;
}

// manager ids are small public numbers, so a plain hash could be reversed by
// hashing them all; the secret salt is what prevents that
function hashManagerId(managerId: number, salt: string): string {
  return createHmac('sha256', salt).update(String(managerId)).digest('hex');
}

/**
 * counts one report. never rejects: a lost count doesn't matter, a broken
 * report does. does nothing unless every env var is set (local dev, forks)
 */
export async function countReport(managerId: number): Promise<void> {
  const {
    KV_REST_API_URL: url,
    KV_REST_API_TOKEN: token,
    STATS_SALT: salt,
  } = process.env;
  if (!url || !token || !salt) return;

  try {
    const redis = new Redis({
      url,
      token,
      retry: false,
      signal: () => AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });
    const day = statsDay(new Date());
    const team = hashManagerId(managerId, salt);

    // one round trip for all of it
    await redis
      .pipeline()
      .incr(dailyReportsKey(day))
      .expire(dailyReportsKey(day), DAILY_KEY_TTL_SECONDS)
      .pfadd(dailyTeamsKey(day), team)
      .expire(dailyTeamsKey(day), DAILY_KEY_TTL_SECONDS)
      // daily keys expire, so the all-time totals need their own
      .incr(ALL_REPORTS_KEY)
      .pfadd(ALL_TEAMS_KEY, team)
      .exec();
  } catch {
    // swallowed on purpose: the user already has their report
  }
}
