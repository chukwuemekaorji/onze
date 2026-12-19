import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyNoTrackParam,
  dropIfNoTrack,
  isNoTrack,
  noTrackHeaders,
} from '../web/no-track.js';
import { fetchSummary } from '../web/summary-api.js';

const PAGE_VIEW = { type: 'pageview', url: 'https://onze.example/' };

beforeEach(() => {
  const items = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => items.get(name) ?? null,
    setItem: (name: string, value: string) => items.set(name, value),
    removeItem: (name: string) => items.delete(name),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('notrack', () => {
  it('is off by default', () => {
    applyNoTrackParam('?example');
    expect(isNoTrack()).toBe(false);
    expect(noTrackHeaders()).toEqual({});
    expect(dropIfNoTrack(PAGE_VIEW)).toBe(PAGE_VIEW);
  });

  it('is set by ?notrack=1, kept on later visits and cleared by ?notrack=0', () => {
    applyNoTrackParam('?notrack=1');
    applyNoTrackParam('');
    expect(isNoTrack()).toBe(true);
    expect(dropIfNoTrack(PAGE_VIEW)).toBeNull();

    applyNoTrackParam('?notrack=0');
    expect(isNoTrack()).toBe(false);
  });

  it('sends the header with the summary request only when set', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ analysisSummary: {} }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await fetchSummary(1);
    applyNoTrackParam('?notrack=1');
    await fetchSummary(1);

    const sent = fetchMock.mock.calls.map(([, init]) => new Headers(init.headers));
    expect(sent.map((headers) => headers.get('x-onze-notrack'))).toEqual([null, '1']);
  });

  it('does not throw when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });
    expect(() => applyNoTrackParam('?notrack=1')).not.toThrow();
    expect(isNoTrack()).toBe(false);
  });
});
