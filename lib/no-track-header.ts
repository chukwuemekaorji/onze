// sent by the browser when ?notrack=1 was set, read by /api/summary.
// browser-safe: both sides import it, so the name can't drift
export const NO_TRACK_HEADER = 'x-onze-notrack';
export const NO_TRACK_VALUE = '1';
