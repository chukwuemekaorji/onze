import { NO_TRACK_HEADER, NO_TRACK_VALUE } from '../lib/no-track-header.js';

// "don't count me": ?notrack=1 on any page sets it, ?notrack=0 clears it
const NO_TRACK_PARAM = 'notrack';
const NO_TRACK_STORAGE_KEY = 'onze:notrack';

export function applyNoTrackParam(search: string): void {
  const value = new URLSearchParams(search).get(NO_TRACK_PARAM);
  try {
    if (value === '1') localStorage.setItem(NO_TRACK_STORAGE_KEY, '1');
    if (value === '0') localStorage.removeItem(NO_TRACK_STORAGE_KEY);
  } catch {
    // storage disabled; the flag can't be remembered
  }
}

export function isNoTrack(): boolean {
  try {
    return localStorage.getItem(NO_TRACK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** the header that tells /api/summary not to count this report */
export function noTrackHeaders(): Record<string, string> {
  return isNoTrack() ? { [NO_TRACK_HEADER]: NO_TRACK_VALUE } : {};
}

/** vercel analytics' beforeSend: null drops the page view or event */
export function dropIfNoTrack<Event>(event: Event): Event | null {
  return isNoTrack() ? null : event;
}
