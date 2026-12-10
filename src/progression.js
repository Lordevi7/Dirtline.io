// Keep the existing key: this release never resets progress or charges old owners.
import { platformModule } from './platform.js';
export const SAVE_REVISION = 'fresh-20261207-reset';
export const SAVE_KEY = `driftline.io.${SAVE_REVISION}.profile`;
export const RESET_KEY = `driftline.io.${SAVE_REVISION}.reset`;
export function clearGameData({ local = globalThis.localStorage } = {}) {
  try { platformModule('data')?.removeItem?.('car_game_profile_v1'); } catch { /* local reset remains available */ }
  try {
    const keys = Array.from({ length: local?.length ?? 0 }, (_, index) => local.key(index));
    for (const key of keys) {
      if (key === 'car_game_profile_v1' || /^(dirtline|driftline)[._-]/i.test(key) && !/^dirtline\.copy\./i.test(key)) local.removeItem(key);
    }
    return true;
  } catch { return false; }
}
// Historical export retained for launchers. Adopt an older profile only when no
// current save exists. Never delete source data, cookies or preferences.
export function resetLegacyProgress({ local = globalThis.localStorage } = {}) {
  try {
    if (local?.getItem(SAVE_KEY) != null) return false;
    const keys = Array.from({ length: local?.length ?? 0 }, (_, i) => local.key(i));
    const candidates = keys.filter(key => /^(dirtline|driftline)[._-]/i.test(key)
      && !/^dirtline\.copy\./i.test(key) && /profile/i.test(key)).reverse();
    for (const key of candidates) {
      try {
        const text = local.getItem(key), raw = JSON.parse(text);
        if (raw && typeof raw === 'object' && (raw.owned || raw.records || Number.isFinite(raw.credits))) {
          local.setItem(SAVE_KEY, text); return true;
        }
      } catch { /* Try the next intact profile. */ }
    }
  } catch { /* Session-only play remains available. */ }
  return false;
}
