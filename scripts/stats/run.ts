/**
 * npm run stats: prints the private usage counts. reads KV_REST_API_URL and
 * KV_REST_API_TOKEN from the shell or .env.local (npx vercel env pull .env.local)
 */

import { Redis } from '@upstash/redis';
import {
  ALL_REPORTS_KEY,
  ALL_TEAMS_KEY,
  dailyReportsKey,
  dailyTeamsKey,
} from '../../lib/usage-counter.js';
import { formatStats, lastDays } from './report.js';

const DAYS_SHOWN = 30;
const ENV_FILE = '.env.local';

try {
  process.loadEnvFile(ENV_FILE);
} catch {
  // no file: the variables may be set in the shell instead
}

const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
if (!url || !token) {
  console.error(
    `KV_REST_API_URL and KV_REST_API_TOKEN are not set. Run: npx vercel env pull ${ENV_FILE}`,
  );
  process.exit(1);
}

const redis = new Redis({ url, token });
const days = lastDays(new Date(), DAYS_SHOWN);

const [reports, teams, totalReports, totalTeams] = await Promise.all([
  redis.mget<(number | null)[]>(...days.map(dailyReportsKey)),
  Promise.all(days.map((day) => redis.pfcount(dailyTeamsKey(day)))),
  redis.get<number>(ALL_REPORTS_KEY),
  redis.pfcount(ALL_TEAMS_KEY),
]);

console.log(
  formatStats({
    days: days.map((day, i) => ({
      day,
      reports: reports[i] ?? 0,
      teams: teams[i] ?? 0,
    })),
    totalReports: totalReports ?? 0,
    totalTeams,
  }),
);
