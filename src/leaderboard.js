import { PLATFORM, platformModule } from './platform.js';
// CrazyGames v3 documents user.submitScore (one portal-configured board),
// not SDK.leaderboard or global score/rank reads. Never ship a backend API key.
export async function submitCareerScore(profile, verifiedResult) {
  const encryptionKey = import.meta.env?.VITE_CG_SCORE_ENCRYPTION_KEY;
  if (PLATFORM !== 'crazygames' || !verifiedResult?.verified || verifiedResult.status !== 'finished' || !encryptionKey) return false;
  try {
    const api = platformModule('user'); if (!api?.submitScore) return false;
    const score = profile.totalWins, iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(encryptionKey), c => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt']);
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(String(score)));
    const combined = new Uint8Array(iv.length + encrypted.byteLength); combined.set(iv); combined.set(new Uint8Array(encrypted), iv.length);
    await api.submitScore({ score, encryptedScore: btoa(String.fromCharCode(...combined)) }); return true;
  } catch { return false; }
}
export function createLeaderboard(profile, tracks) {
  const session = new Map(); let selected = 0;
  const dialog = document.createElement('dialog'); dialog.className = 'leaderboard-dialog';
  dialog.innerHTML = '<header><h2>LAP RECORDS</h2><button type="button" aria-label="Close leaderboards">×</button></header><nav aria-label="Select map"></nav><p class="board-summary"></p><ol></ol><p>Personal bests and verified records from this play session.</p>';
  dialog.querySelector('header button').onclick = () => dialog.close();
  for (let map = 0; map < tracks.length; map++) {
    const button = document.createElement('button'); button.textContent = tracks[map].course.name;
    button.onclick = () => { selected = map; render(); }; dialog.querySelector('nav').append(button);
  }
  function render() {
    const best = profile.bestLapTimesByMap[selected];
    dialog.querySelector('.board-summary').textContent = `${profile.displayName} · ${profile.totalWins} wins · ${profile.xp} XP · Personal best: ${best ? (best / 1000).toFixed(3) + 's' : 'No verified lap yet'}`;
    Array.from(dialog.querySelector('nav').children).forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
    const records = [...(session.get(selected)?.values() ?? [])].sort((a, b) => a.bestLapMs - b.bestLapMs);
    dialog.querySelector('ol').replaceChildren(...records.map((r, i) => {
      const row = document.createElement('li'); row.textContent = `${i + 1}. ${r.name} — ${(r.bestLapMs / 1000).toFixed(3)}s`; return row;
    }));
  }
  document.body.append(dialog);
  for (const parentId of ['header-options', 'mp-live-results', 'result-panel']) {
    const parent = document.getElementById(parentId) ?? (parentId === 'header-options' ? document.querySelector('.header-options') : null);
    if (!parent) continue;
    const button = document.createElement('button'); button.type = 'button'; button.className = 'board-open'; button.textContent = 'LEADERBOARDS';
    button.onclick = () => { render(); dialog.showModal(); }; parent.append(button);
  }
  return {
    record(results, mapId, roster) {
      if (!session.has(mapId)) session.set(mapId, new Map());
      for (const r of results) {
        if (!r.verified || !Number.isSafeInteger(r.bestLapMs) || r.bestLapMs <= 0) continue;
        const key = roster.find(p => p.slot === r.slot)?.peerId ?? r.name;
        const old = session.get(mapId).get(key);
        if (!old || r.bestLapMs < old.bestLapMs) session.get(mapId).set(key, r);
      }
    },
  };
}
