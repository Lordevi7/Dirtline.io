export const PROFILE_KEY = 'car_game_profile_v1';
const blocked = /fuck|shit|bitch|cunt|nigg|fagg|whore|naz[i1]|h[i1]tler|asshole|dick|pussy/i;
const filtered = name => blocked.test(name.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't'));
export function cleanDisplayName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim();
  return /^[a-z0-9]{3,16}$/i.test(name) && !filtered(name) ? name : '';
}
export function cleanPlayerName(value, portal) {
  if (portal !== 'crazygames') return cleanDisplayName(value);
  return typeof value === 'string' && /^[a-z0-9._]{3,20}$/i.test(value) && !filtered(value.replace(/[._]/g, '')) ? value : '';
}
export function normalizeAccount(raw) {
  const count = v => Number.isSafeInteger(v) && v >= 0 ? Math.min(v, 999999999) : 0;
  const records = {};
  for (const [key, value] of Object.entries(raw?.bestLapTimesByMap ?? {})) {
    if (/^\d{1,2}$/.test(key) && Number.isSafeInteger(value) && value > 0) records[key] = value;
  }
  return { displayName: cleanPlayerName(raw?.displayName, raw?.identitySource), avatar: typeof raw?.avatar === 'string' && /^https:\/\//.test(raw.avatar) ? raw.avatar.slice(0, 1024) : '',
    identitySource: raw?.identitySource === 'crazygames' ? 'crazygames' : 'guest',
    coins: count(raw?.credits ?? raw?.coins), xp: count(raw?.xp), totalWins: count(raw?.totalWins), totalRaces: count(raw?.totalRaces),
    bestLapTimesByMap: records, multiplayerAwards: Array.isArray(raw?.multiplayerAwards) ? raw.multiplayerAwards.filter(x => typeof x === 'string').slice(-100) : [] };
}
export function promptDisplayName(profile, save) {
  if (!globalThis.document || cleanPlayerName(profile.displayName, profile.identitySource)) return Promise.resolve(profile.displayName);
  return new Promise(resolve => {
    const dialog = document.createElement('dialog'); dialog.className = 'account-dialog';
    dialog.innerHTML = '<form><h2>YOUR DRIVER NAME</h2><p>Choose 3–16 letters or numbers.</p><input aria-label="Display name" maxlength="16" autocomplete="nickname" required pattern="[A-Za-z0-9]{3,16}"><p role="status"></p><button class="action action-primary">SAVE NAME</button></form>';
    dialog.addEventListener('cancel', e => e.preventDefault());
    dialog.querySelector('form').onsubmit = e => {
      e.preventDefault(); const name = cleanDisplayName(dialog.querySelector('input').value);
      if (!name) { dialog.querySelector('[role=status]').textContent = 'Use a clean name with 3–16 letters or numbers.'; return; }
      profile.displayName = name; profile.identitySource = 'guest'; save(profile); dialog.close(); dialog.remove(); resolve(name);
    };
    document.body.append(dialog); dialog.showModal();
  });
}
