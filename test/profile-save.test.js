import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeProfile, readProfile, saveProfile, setPart, setEngine, vehicleTune } from '../src/profile.js';
import { ENGINES } from '../src/engines.js';
import { restorePuristSetup } from '../src/purist.js';
import { RESET_KEY, SAVE_KEY, SAVE_REVISION, resetLegacyProgress } from '../src/progression.js';

function storage(entries = []) {
  const data = new Map(entries);
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index],
    getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
}

test('retired EV saves use Inline and keep progress, parts and the previous Purist setup', () => {
  const raw = normalizeProfile({ credits: 2800, owned: { engine: 3, turbo: 2 }, equipped: { engine: 2, turbo: 1 },
    ownedEngines: ['inline', 'v'], records: [{ rank: 2, time: 310, course: 0, stars: 6 }] });
  const profile = normalizeProfile({ ...raw, engineType: 'electric', ownedEngines: [...raw.ownedEngines, 'electric'],
    puristSetup: { engineType: 'electric', equipped: { ...raw.equipped } } });
  assert.deepEqual(Object.keys(ENGINES), ['inline', 'v', 'w', 'flat', 'rotary']);
  assert.equal(profile.engineType, 'inline');
  assert.deepEqual(profile.ownedEngines, ['inline', 'v']);
  assert.equal(profile.credits, raw.credits);
  assert.deepEqual(profile.records, raw.records);
  assert.deepEqual(profile.owned, raw.owned);
  assert.equal(setEngine(profile, 'electric'), false);
  assert.equal(vehicleTune({}, 'electric').powertrain.id, 'inline');
  assert.equal(profile.puristSetup.engineType, 'inline');
  assert.equal(restorePuristSetup(profile), true);
  assert.deepEqual(profile.equipped, raw.equipped);
  assert.deepEqual(normalizeProfile(profile), profile);
});

test('release removes legacy game saves, sessions and cookies, starts at zero, and preserves newly earned progress', (t) => {
  const old = normalizeProfile({ credits: 9000, owned: { aero: 3, engine: 2 }, equipped: { aero: 3, engine: 2 },
    racesCompleted: 25, ownedEngines: ['inline', 'v'], engineType: 'v', palette: 6, number: '99',
    ownedTyres: ['medium', 'soft', 'wet'], tyre: 'rally', unlockedTyres: ['rally'], unlockedPaints: [6],
    dailyRewards: { startDay: 20_000, lastSeenDay: 20_004, claimedDays: [20_000, 20_004] },
    records: [{ rank: 1, time: 310, course: 0, stars: 7 }], careerPoints: [100], challengeCompleted: [true],
    championshipResults: [[0, 1, 2, 3, 4, 5]] });
  const previousRevision = 'fresh-20261205';
  const oldSaveKey = `driftline.io.${previousRevision}.profile`;
  const oldResetKey = `driftline.io.${previousRevision}.reset`;
  const local = storage([['dirtline.profile.v3', JSON.stringify(old)], ['driftline.profile', JSON.stringify(old)],
    [oldSaveKey, JSON.stringify(old)], [oldResetKey, previousRevision],
    ['dirtline.graphics.v1', 'high'], ['dirtline.sound', 'off'], ['unrelated-app', 'keep']]);
  const session = storage([['dirtline.session', JSON.stringify(old)], ['unrelated-app', 'keep']]);
  const deleted = [];
  const cookies = { get cookie() { return 'dirtline.progress=old; driftline.engine=v; unrelated=keep'; }, set cookie(value) { deleted.push(value); } };
  for (const [key, value] of Object.entries({ localStorage: local, sessionStorage: session, document: cookies })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key]; });
  }
  const profile = readProfile();
  assert.deepEqual(profile, normalizeProfile(null)); assert.equal(profile.credits, 0);
  assert.deepEqual(profile.ownedEngines, ['inline']); assert.ok(Object.values(profile.owned).every((value) => value === 0));
  assert.ok(profile.records.every((record) => record === null)); assert.equal(profile.racesCompleted, 0);
  assert.equal(local.getItem('dirtline.profile.v3'), null); assert.equal(local.getItem('driftline.profile'), null);
  assert.equal(local.getItem(oldSaveKey), null); assert.equal(local.getItem(oldResetKey), null);
  assert.equal(local.getItem('dirtline.graphics.v1'), 'high'); assert.equal(local.getItem('dirtline.sound'), 'off');
  assert.equal(session.getItem('dirtline.session'), null); assert.equal(session.getItem('unrelated-app'), 'keep');
  assert.equal(local.getItem('unrelated-app'), 'keep'); assert.equal(local.getItem(RESET_KEY), SAVE_REVISION);
  assert.ok(deleted.some((value) => value.startsWith('dirtline.progress=; Max-Age=0;')));
  assert.ok(deleted.every((value) => !value.startsWith('unrelated=')));
  assert.equal(setPart(profile, 'aero', 1), false);
  profile.credits = 600; assert.equal(setPart(profile, 'aero', 1), true); assert.equal(profile.credits, 240);
  assert.equal(saveProfile(profile), true); assert.ok(local.getItem(SAVE_KEY)); assert.deepEqual(readProfile(), profile);
  assert.equal(resetLegacyProgress(), false, 'the requested reset must run once, not on every reload');
});

test('the new reset clears an existing current save when its reset marker is absent', () => {
  const local = storage([[SAVE_KEY, JSON.stringify({ credits: 8000 })], ['dirtline.graphics.v1', 'medium'], ['dirtline.sound', 'on']]);
  const session = storage([['driftline.career', 'old'], ['other.session', 'keep']]);
  assert.equal(resetLegacyProgress({ local, session, cookies: null }), true);
  assert.equal(local.getItem(SAVE_KEY), null);
  assert.equal(local.getItem(RESET_KEY), SAVE_REVISION);
  assert.equal(local.getItem('dirtline.graphics.v1'), 'medium'); assert.equal(local.getItem('dirtline.sound'), 'on');
  assert.equal(session.getItem('driftline.career'), null); assert.equal(session.getItem('other.session'), 'keep');
  local.setItem(SAVE_KEY, JSON.stringify({ credits: 400 }));
  assert.equal(resetLegacyProgress({ local, session, cookies: null }), false);
  assert.equal(JSON.parse(local.getItem(SAVE_KEY)).credits, 400);
});

test('migration tolerates unavailable storage and expires game cookies on parent paths', () => {
  const deleted = [], blocked = { getItem() { throw Error('disabled'); }, setItem() { throw Error('disabled'); } };
  const cookies = { get cookie() { return 'driftline.progress=old'; }, set cookie(value) { deleted.push(value); } };
  assert.equal(resetLegacyProgress({ local: blocked, session: null, cookies, pathname: '/games/driftline/index.html' }), true);
  assert.ok(deleted.some((value) => value.includes('Path=/games/driftline;')));
  assert.ok(deleted.some((value) => value.includes('Path=/;')));
});

test('loading a current save removes retired feature data from storage and preserves earned progress', (t) => {
  const profile = normalizeProfile({ credits: 1800, owned: { handling: 2 }, equipped: { handling: 1 },
    records: [{ rank: 1, time: 310, course: 0, stars: 7 }] });
  const legacy = { ...profile, spotterEnabled: false, pitService: { selected: 'full' },
    activeContract: 'pit', contracts: { ...profile.contracts, pit: 1 }, completedContracts: ['pit'] };
  const local = storage([[RESET_KEY, SAVE_REVISION], [SAVE_KEY, JSON.stringify(legacy)]]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage; });
  assert.deepEqual(readProfile(), profile);
  assert.deepEqual(JSON.parse(local.getItem(SAVE_KEY)), profile);
  assert.deepEqual(readProfile(), profile, 'the migrated save survives subsequent loads');
});

test('requested reset clears the previous current release once and preserves the Copy save', () => {
  const previousRevision = 'fresh-20261206';
  const previousKey = `driftline.io.${previousRevision}.profile`;
  const copyKey = 'dirtline.copy.unlimited-20261207.profile';
  const copyMarker = 'dirtline.copy.unlimited-20261207.reset';
  const local = storage([[previousKey, JSON.stringify({ credits: 8000, racesCompleted: 20 })],
    [`driftline.io.${previousRevision}.reset`, previousRevision], [copyKey, 'unlimited-save'], [copyMarker, 'unlimited-20261207']]);
  const session = storage([['dirtline.copy.session', 'copy'], ['driftline.career', 'old']]);
  const deleted = [];
  const cookies = { get cookie() { return 'dirtline.copy.progress=copy; driftline.progress=old'; }, set cookie(value) { deleted.push(value); } };
  assert.equal(resetLegacyProgress({ local, session, cookies }), true);
  assert.equal(local.getItem(previousKey), null);
  assert.equal(local.getItem(copyKey), 'unlimited-save');
  assert.equal(local.getItem(copyMarker), 'unlimited-20261207');
  assert.equal(session.getItem('dirtline.copy.session'), 'copy');
  assert.equal(session.getItem('driftline.career'), null);
  assert.ok(deleted.some(value => value.startsWith('driftline.progress=')));
  assert.ok(deleted.every(value => !value.startsWith('dirtline.copy.')));
  local.setItem(SAVE_KEY, JSON.stringify({ credits: 400 }));
  assert.equal(resetLegacyProgress({ local, session, cookies }), false);
  assert.equal(JSON.parse(local.getItem(SAVE_KEY)).credits, 400);
  assert.equal(local.getItem(copyKey), 'unlimited-save');
});
