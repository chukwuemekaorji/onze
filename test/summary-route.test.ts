import { createHmac } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  commands: [] as unknown[][],
  exec: vi.fn<() => Promise<unknown>>(),
  redisOptions: vi.fn(),
  generate: vi.fn<(managerId: number) => Promise<unknown>>(),
  waitUntil: vi.fn<(work: Promise<unknown>) => void>(),
}));

vi.mock('@upstash/redis', () => {
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      mocks.commands.push([name, ...args]);
      return pipeline;
    };
  const pipeline = {
    incr: record('incr'),
    expire: record('expire'),
    pfadd: record('pfadd'),
    exec: mocks.exec,
  };
  return {
    Redis: class {
      constructor(options: unknown) {
        mocks.redisOptions(options);
      }
      pipeline = () => pipeline;
    },
  };
});
vi.mock('@vercel/functions', () => ({ waitUntil: mocks.waitUntil }));
vi.mock('../lib/generate-analysis-summary.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/generate-analysis-summary.js')>()),
  generateAnalysisSummary: mocks.generate,
}));

const { default: handler } = await import('../api/summary.js');

const MANAGER_ID = 7654321;
const SALT = 'test-salt';
const SUMMARY = { teamName: 'Test XI' };
const TTL_SECONDS = 400 * 24 * 60 * 60;
const ENV_VARS = ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'STATS_SALT'];

async function post(managerId: number, headers: Record<string, string> = {}) {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  // only the parts of vercel's request and response the route touches
  const req = {
    method: 'POST',
    body: { managerId },
    headers,
  } as unknown as VercelRequest;
  await handler(req, { status } as unknown as VercelResponse);
  return { status, json };
}

function backgroundWork(): Promise<unknown> | undefined {
  return mocks.waitUntil.mock.calls[0]?.[0];
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-19T23:30:00Z'), toFake: ['Date'] });
  vi.stubEnv('KV_REST_API_URL', 'https://redis.example');
  vi.stubEnv('KV_REST_API_TOKEN', 'token');
  vi.stubEnv('STATS_SALT', SALT);
  mocks.exec.mockResolvedValue([]);
  mocks.generate.mockResolvedValue(SUMMARY);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  mocks.commands.length = 0;
});

describe('counting in /api/summary', () => {
  it('counts the report and the hashed team, and expires only the daily keys', async () => {
    await post(MANAGER_ID);
    await backgroundWork();

    const team = createHmac('sha256', SALT).update(String(MANAGER_ID)).digest('hex');
    expect(mocks.commands).toEqual([
      ['incr', 'stats:reports:2026-12-19'],
      ['expire', 'stats:reports:2026-12-19', TTL_SECONDS],
      ['pfadd', 'stats:teams:2026-12-19', team],
      ['expire', 'stats:teams:2026-12-19', TTL_SECONDS],
      ['incr', 'stats:reports:all'],
      ['pfadd', 'stats:teams:all', team],
    ]);
    expect(mocks.exec).toHaveBeenCalledOnce();
  });

  it('never sends the raw id to redis or the logs, even on failure', async () => {
    const logs = (['log', 'info', 'warn', 'error'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    mocks.exec.mockRejectedValue(new Error('redis down'));
    await post(MANAGER_ID);
    await backgroundWork();

    expect(mocks.exec).toHaveBeenCalledOnce();
    expect(JSON.stringify(mocks.commands)).not.toContain(String(MANAGER_ID));
    expect(JSON.stringify(mocks.redisOptions.mock.calls)).not.toContain(
      String(MANAGER_ID),
    );
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });

  it('skips the bundled example, whose id the route rejects', async () => {
    const { status } = await post(0);
    expect(status).toHaveBeenCalledWith(400);
    expect(mocks.waitUntil).not.toHaveBeenCalled();
  });

  it('skips a request with the notrack header but still answers it', async () => {
    const { status, json } = await post(MANAGER_ID, { 'x-onze-notrack': '1' });
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ analysisSummary: SUMMARY });
    expect(mocks.waitUntil).not.toHaveBeenCalled();
  });

  it.each(ENV_VARS)('skips redis entirely without %s', async (name) => {
    vi.stubEnv(name, '');
    const { status } = await post(MANAGER_ID);
    await backgroundWork();
    expect(status).toHaveBeenCalledWith(200);
    expect(mocks.redisOptions).not.toHaveBeenCalled();
  });

  it('does not count a report that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.generate.mockRejectedValue(new Error('boom'));
    const { status } = await post(MANAGER_ID);
    expect(status).toHaveBeenCalledWith(500);
    expect(mocks.waitUntil).not.toHaveBeenCalled();
  });

  it('answers normally when redis fails', async () => {
    mocks.exec.mockRejectedValue(new Error('redis down'));
    const { status, json } = await post(MANAGER_ID);
    await expect(backgroundWork()).resolves.toBeUndefined();
    expect(status.mock.calls).toEqual([[200]]);
    expect(json).toHaveBeenCalledWith({ analysisSummary: SUMMARY });
  });

  it('answers without waiting for a redis that hangs', async () => {
    mocks.exec.mockReturnValue(new Promise(() => {}));
    const { status } = await post(MANAGER_ID);
    expect(status).toHaveBeenCalledWith(200);
  });

  it('gives redis a timeout and no retries', async () => {
    await post(MANAGER_ID);
    expect(mocks.redisOptions).toHaveBeenCalledWith(
      expect.objectContaining({ retry: false, signal: expect.any(Function) }),
    );
  });
});
