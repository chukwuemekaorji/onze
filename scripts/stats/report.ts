/** the text npm run stats prints (pure) */

import { statsDay } from '../../lib/usage-counter.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const COLUMN_WIDTH = 12;

export interface DayStats {
  day: string;
  reports: number;
  teams: number;
}

export interface UsageStats {
  days: DayStats[];
  totalReports: number;
  totalTeams: number;
}

/** the last `count` utc days, newest first, today included */
export function lastDays(today: Date, count: number): string[] {
  return Array.from({ length: count }, (_, daysAgo) =>
    statsDay(new Date(today.getTime() - daysAgo * MS_PER_DAY)),
  );
}

function row(day: string, reports: string, teams: string): string {
  return (
    day.padEnd(COLUMN_WIDTH) +
    reports.padStart(COLUMN_WIDTH) +
    teams.padStart(COLUMN_WIDTH)
  );
}

export function formatStats({ days, totalReports, totalTeams }: UsageStats): string {
  return [
    `Last ${days.length} days (UTC)`,
    '',
    row('day', 'reports', 'teams'),
    ...days.map(({ day, reports, teams }) => row(day, String(reports), String(teams))),
    '',
    `Total reports: ${totalReports}`,
    // a hyperloglog estimates, with a standard error of 0.81%
    `Unique teams, all time: about ${totalTeams}`,
  ].join('\n');
}
