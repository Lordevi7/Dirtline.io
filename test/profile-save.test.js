import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeProfile, readProfile, saveProfile, setPart, setEngine, vehicleTune } from '../src/profile.js';
import { ENGINES } from '../src/engines.js';
import { restorePuristSetup } from '../src/purist.js';
import { clearGameData, RESET_KEY, SAVE_KEY, SAVE_REVISION, resetLegacyProgress } from '../src/progression.js';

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

test('migration adopts a legacy profile intact without deleting saves or preferences', (t) => {
  const old=normalizeProfile({credits:9000,owned:{engine:3,aero:2},equipped:{engine:2,aero:1},ownedBodies:['stock','fastback'],records:[{rank:1,time:310,course:0,stars:7}],racesCompleted:25});
  const text=JSON.stringify(old),local=storage([['dirtline.profile.v3',text],['dirtline.graphics.v1','high'],['dirtline.copy.profile','separate']]);
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,value:local});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;});
  assert.deepEqual(readProfile(),old);assert.equal(local.getItem('dirtline.profile.v3'),text);assert.equal(local.getItem('dirtline.graphics.v1'),'high');assert.equal(local.getItem('dirtline.copy.profile'),'separate');
  assert.equal(resetLegacyProgress(),false);assert.deepEqual(readProfile(),old);
});
test('a current profile survives without the historical reset marker',()=>{
  const text=JSON.stringify({credits:8000}),local=storage([[SAVE_KEY,text],['dirtline.profile.v3','{"credits":1}']]);
  assert.equal(resetLegacyProgress({local}),false);assert.equal(local.getItem(SAVE_KEY),text);
});
test('unavailable storage never prevents play or modifies cookies',()=>{
  const blocked={getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}},deleted=[];
  const cookies={get cookie(){return 'driftline.progress=old'},set cookie(v){deleted.push(v)}};
  assert.equal(resetLegacyProgress({local:blocked,cookies}),false);assert.deepEqual(deleted,[]);
});

test('loading a current save removes retired feature data from storage and preserves earned progress', (t) => {
  const profile = normalizeProfile({ credits: 1800, owned: { handling: 2 }, equipped: { handling: 1 },
    records: [{ rank: 1, time: 310, course: 0, stars: 7 }] });
  const legacy = { ...profile, cameraView: 'cockpit', spotterEnabled: false, pitService: { selected: 'full' },
    activeContract: 'pit', contracts: { ...profile.contracts, pit: 1 }, completedContracts: ['pit'] };
  const local = storage([[RESET_KEY, SAVE_REVISION], [SAVE_KEY, JSON.stringify(legacy)]]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage; });
  assert.deepEqual(readProfile(), profile);
  assert.deepEqual(JSON.parse(local.getItem(SAVE_KEY)), profile);
  assert.deepEqual(readProfile(), profile, 'the migrated save survives subsequent loads');
});

test('legacy adoption preserves the Copy edition, old marker, sessions and cookies',()=>{
  const text=JSON.stringify({credits:8000,racesCompleted:20});
  const local=storage([['driftline.io.fresh-20261206.profile',text],['dirtline.copy.profile','unlimited-save']]);
  const session=storage([['driftline.career','keep']]),deleted=[],cookies={get cookie(){return 'driftline.progress=old'},set cookie(v){deleted.push(v)}};
  assert.equal(resetLegacyProgress({local,session,cookies}),true);assert.equal(local.getItem(SAVE_KEY),text);
  assert.equal(local.getItem('driftline.io.fresh-20261206.profile'),text);assert.equal(local.getItem('dirtline.copy.profile'),'unlimited-save');assert.equal(session.getItem('driftline.career'),'keep');assert.deepEqual(deleted,[]);
});

test('full reset removes Dirtline saves and settings while preserving the Copy edition and other apps',()=>{
  const local=storage([[SAVE_KEY,'save'],['dirtline.graphics.v1','low'],['dirtline.sound','off'],['driftline.io.old.profile','old'],['dirtline.copy.profile','separate'],['other.app','keep']]);
  assert.equal(clearGameData({local}),true);
  assert.equal(local.getItem(SAVE_KEY),null);assert.equal(local.getItem('dirtline.graphics.v1'),null);assert.equal(local.getItem('dirtline.sound'),null);assert.equal(local.getItem('driftline.io.old.profile'),null);
  assert.equal(local.getItem('dirtline.copy.profile'),'separate');assert.equal(local.getItem('other.app'),'keep');
  assert.equal(resetLegacyProgress({local}),false);
});
