import test from 'node:test';
import assert from 'node:assert/strict';
import { initPlatform, requestRewardedAd, onAdState, isAdActive, gameplayStart, gameplayStop } from '../src/platform.js';
import { loadProfile, normalizeProfile, saveProfile } from '../src/profile.js';

test('SDK init gates cloud saves; rewarded errors pay nothing and only completed callbacks pay once', async () => {
  const cloud = new Map(), local = new Map(), states = []; let callbacks, starts = 0, stops = 0;
  globalThis.document = { getElementById: () => null };
  globalThis.localStorage = { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, v) };
  globalThis.CrazyGames = { SDK: { environment: 'crazygames', init: async () => {}, data: { getItem: k => cloud.get(k) ?? null, setItem: (k, v) => cloud.set(k, v) },
    game: { gameplayStart() { starts++; }, gameplayStop() { stops++; } },
    ad: { requestAd(type, value) { assert.equal(type, 'rewarded'); callbacks = value; } },
  } };
  try {
    assert.equal(await initPlatform(), true); const remove = onAdState(value => states.push(value));
    const profile = normalizeProfile({ credits: 123, displayName: 'Driver123' }); assert.equal(saveProfile(profile), true);
    assert.equal(JSON.parse(cloud.get('car_game_profile_v1')).coins, 123);
    local.set('car_game_profile_v1', JSON.stringify({ credits: 999 })); assert.equal((await loadProfile()).credits, 123);
    let paid = 0; const errorAd = requestRewardedAd(() => paid++); callbacks.adStarted(); assert.ok(isAdActive()); callbacks.adError(); await errorAd; assert.equal(paid, 0);
    const completed = requestRewardedAd(() => paid++); callbacks.adStarted(); callbacks.adFinished(); callbacks.adFinished(); await completed;
    assert.equal(paid, 1); assert.equal(isAdActive(), false); assert.deepEqual(states, [true, false, true, false]);
    gameplayStart(); gameplayStart(); gameplayStop(); gameplayStop(); assert.equal(starts, 1); assert.equal(stops, 1);
    remove();
  } finally { delete globalThis.document; delete globalThis.localStorage; delete globalThis.CrazyGames; }
});
