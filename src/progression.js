export const SAVE_REVISION = 'fresh-20261207-reset';
export const SAVE_KEY = `driftline.io.${SAVE_REVISION}.profile`;
export const RESET_KEY = `driftline.io.${SAVE_REVISION}.reset`;
const preferences = new Set(['dirtline.graphics.v1', 'dirtline.sound']);
const progressKey = (key) => /^(?:dirtline|driftline)(?:[._-]|$)/i.test(key)
  && !/^dirtline\.copy\./i.test(key) && !preferences.has(key);

// One release migration. Newly earned progress survives every later reload.
// Preserve graphics, sound, and other apps sharing the same browser origin.
export function resetLegacyProgress({ local = globalThis.localStorage, session = globalThis.sessionStorage,
  cookies = globalThis.document, pathname = globalThis.location?.pathname ?? '/' } = {}) {
  let reset = true;
  try { reset = local?.getItem(RESET_KEY) !== SAVE_REVISION; } catch { /* storage may be disabled */ }
  if (!reset) return false;
  for (const storage of [local, session]) {
    try {
      const keys = Array.from({ length: storage?.length ?? 0 }, (_, index) => storage.key(index));
      for (const key of keys) if (progressKey(key)) storage.removeItem(key);
    } catch { /* fresh in-memory defaults still work */ }
  }
  try {
    const paths = new Set(['/', pathname]);
    const segments = pathname.split('/');
    while (segments.length > 1) { segments.pop(); paths.add(segments.join('/') || '/'); }
    for (const cookie of (cookies?.cookie ?? '').split(';')) {
      const name = cookie.split('=')[0].trim();
      if (!progressKey(name)) continue;
      for (const path of paths) cookies.cookie = `${name}=; Max-Age=0; Path=${path}; SameSite=Lax`;
    }
  } catch { /* cookies are optional */ }
  try { local?.setItem(RESET_KEY, SAVE_REVISION); } catch { /* do not prevent boot */ }
  return true;
}
