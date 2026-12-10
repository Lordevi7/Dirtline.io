// The only portal-specific build switch. Network IDs never depend on this value.
export const PLATFORM = 'crazygames';
const URLS = { crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js', poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js' };
let sdk = null, initializing = null, playing = false, adActive = false;
const adListeners = new Set();
const bounded = (work, ms = 5000) => new Promise(resolve => {
  const timer = setTimeout(() => resolve(null), ms);
  Promise.resolve(work).then(v => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(null); });
});
export function platformModule(name) { try { return sdk?.[name] ?? null; } catch { return null; } }
export function initPlatform() {
  return initializing ??= (async () => {
    if (PLATFORM === 'web' || !globalThis.document) return false;
    try {
      const existing = PLATFORM === 'crazygames' ? globalThis.CrazyGames?.SDK : globalThis.PokiSDK;
      if (!existing) {
        const loaded = await bounded(new Promise(resolve => {
          const script = document.createElement('script'); script.src = URLS[PLATFORM]; script.async = true;
          script.onload = () => resolve(true); script.onerror = () => { script.remove(); resolve(false); };
          document.head.append(script);
        }));
        if (!loaded) return false;
      }
      const candidate = PLATFORM === 'crazygames' ? globalThis.CrazyGames?.SDK : globalThis.PokiSDK;
      if (!candidate?.init) return false;
      const initialized = await bounded(Promise.resolve(candidate.init()).then(() => true));
      if (!initialized) return false;
      // The CrazyGames local SDK simulates ads/data; use the real local fallback.
      if (PLATFORM === 'crazygames' && candidate.environment !== 'crazygames') return false;
      sdk = candidate;
      if (PLATFORM === 'poki') { try { sdk.gameLoadingFinished?.(); } catch { /* optional */ } }
      return true;
    } catch { return false; }
  })();
}
export function clearAllBanners() {
  try { platformModule('banner')?.clearAllBanners?.(); } catch { /* unavailable */ }
  const banner = globalThis.document?.getElementById('lobby-banner'); if (banner) banner.hidden = true;
}
export async function showLobbyBanner() {
  if (PLATFORM !== 'crazygames' || playing || adActive) return;
  const banner = globalThis.document?.getElementById('lobby-banner'), api = platformModule('banner');
  if (!banner || !api?.requestBanner || globalThis.innerWidth < 760) return;
  try { banner.hidden = false; await api.requestBanner({ id: 'lobby-banner', width: 728, height: 90 }); }
  catch { banner.hidden = true; }
  if (playing || adActive) clearAllBanners();
}
export function gameplayStart() {
  if (playing || adActive) return; clearAllBanners();
  playing = true;
  try { (PLATFORM === 'crazygames' ? platformModule('game') : sdk)?.gameplayStart?.(); } catch { /* optional */ }
}
export function gameplayStop() {
  if (!playing) return; playing = false;
  try { (PLATFORM === 'crazygames' ? platformModule('game') : sdk)?.gameplayStop?.(); } catch { /* optional */ }
}
export function onAdState(listener) { adListeners.add(listener); return () => adListeners.delete(listener); }
export const isAdActive = () => adActive;
export const canReward = () => Boolean(sdk && (PLATFORM === 'poki' ? sdk.rewardedBreak : platformModule('ad')?.requestAd));
function adState(value) { adActive = value; for (const listener of adListeners) listener(value); }
// Midgame/commercial ads are intentionally absent. Only explicit rewards exist.
export async function requestRewardedAd(onReward) {
  if (!canReward() || adActive || playing) return false;
  let rewarded = false;
  const reward = () => { if (!rewarded) { rewarded = true; onReward?.(); } };
  if (PLATFORM === 'poki') {
    try { adState(true); if (await sdk.rewardedBreak()) reward(); } catch { /* no reward */ }
    finally { adState(false); void showLobbyBanner(); }
    return rewarded;
  }
  return new Promise(resolve => {
    let done = false;
    const finish = () => { if (done) return; done = true; adState(false); void showLobbyBanner(); resolve(rewarded); };
    try {
      const request = platformModule('ad').requestAd('rewarded', {
        adStarted: () => { if (!done) adState(true); },
        adFinished: () => { if (!done) reward(); finish(); }, adError: finish,
      });
      Promise.resolve(request).catch(finish);
    } catch { finish(); }
  });
}
