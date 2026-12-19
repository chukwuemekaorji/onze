import { describe, expect, it } from 'vitest';
import { formatStats, lastDays } from '../scripts/stats/report.js';

describe('npm run stats', () => {
  it('lists utc days newest first, across a month end', () => {
    expect(lastDays(new Date('2026-12-02T00:10:00Z'), 3)).toEqual([
      '2026-12-02',
      '2026-12-01',
      '2026-11-30',
    ]);
  });

  it('prints each day and the totals', () => {
    const text = formatStats({
      days: [{ day: '2026-12-02', reports: 12, teams: 7 }],
      totalReports: 340,
      totalTeams: 95,
    });
    expect(text).toMatch(/2026-12-02\s+12\s+7/);
    expect(text).toContain('Total reports: 340');
    expect(text).toContain('Unique teams, all time: about 95');
  });
});
