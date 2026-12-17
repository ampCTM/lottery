// User settings kept in localStorage on this device only.

/** @typedef {{budget:number, count:number, mode:'top'|'bottom'|'both', unit:number, weights:{hot:number, gap:number, day:number}}} Settings */

const KEY = 'lottorank.settings.v1';
const MODES = ['top', 'bottom', 'both'];
export const MAX_UNIT = 1000;

/** @type {Settings} */
export const DEFAULT_SETTINGS = Object.freeze({
  budget: 100, count: 5, mode: 'both', unit: 1, weights: Object.freeze({ hot: 1, gap: 1, day: 1 }),
});

const int = (v, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** @returns {Settings} */
export function clampSettings(s = {}) {
  const w = s.weights || {};
  return {
    budget: Math.max(0, int(s.budget ?? DEFAULT_SETTINGS.budget, 0)),
    count: clamp(int(s.count ?? DEFAULT_SETTINGS.count, DEFAULT_SETTINGS.count), 1, 55),
    mode: MODES.includes(s.mode) ? s.mode : 'both',
    unit: int(s.unit, 0) >= 1 ? Math.min(MAX_UNIT, int(s.unit, 0)) : DEFAULT_SETTINGS.unit,
    weights: {
      hot: clamp(int(w.hot ?? 1, 1), 0, 3),
      gap: clamp(int(w.gap ?? 1, 1), 0, 3),
      day: clamp(int(w.day ?? 1, 1), 0, 3),
    },
  };
}

/** @returns {Settings} */
export function loadSettings(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return clampSettings({ ...DEFAULT_SETTINGS });
    return clampSettings(JSON.parse(raw));
  } catch {
    return clampSettings({ ...DEFAULT_SETTINGS });
  }
}

export function saveSettings(storage, s) {
  try {
    storage.setItem(KEY, JSON.stringify(clampSettings(s)));
  } catch {
    // storage full or blocked (private mode): settings just won't persist
  }
}
