import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR_BODIES, bodyUnlocked, setBody } from '../src/bodies.js';
import { applySponsorResult, claimMilestone, MILESTONES, milestoneState, selectContract } from '../src/driver-progress.js';
import { EVENTS, normalizeProfile, resetCareerProgress, vehicleTune } from '../src/profile.js';
import { puristEligibility } from '../src/purist.js';
import { createReplayRecorder, replayAngle } from '../src/replay.js';

const cleared = count => normalizeProfile({ records: EVENTS.map((event, index) => index < count ? { rank: 1, time: 180, course: event.course, stars: 7 } : null) });
const result = extra => ({ contract: 'finish', finished: true, rank: 2, contacts: 0, offTrack: 0, perfectStart: false, ...extra });

test('old saves gain safe body/contract/milestone defaults without resetting inventory or records', () => {
  const profile = cleared(12); profile.credits = 3400; profile.owned.handling = profile.equipped.handling = 2;
  for (const key of ['ownedBodies','body','contracts','activeContract','completedContracts','claimedMilestones']) delete profile[key];
  const migrated = normalizeProfile(profile);
  assert.equal(migrated.credits, 3400); assert.equal(migrated.equipped.handling, 2);
  assert.deepEqual(migrated.records, profile.records); assert.deepEqual(migrated.ownedBodies, ['stock']);
  assert.equal(migrated.activeContract, null); assert.deepEqual(normalizeProfile(migrated), migrated);
});
test('body purchases charge once, reject missing credits, preserve tune and Purist legality', () => {
  const profile = normalizeProfile({ bodyPurchaseVersion: 1, claimedMilestones: ['season-1'], credits: 10_000, owned: { handling: 2 }, equipped: { handling: 2 } });
  const tune = vehicleTune(profile.equipped, profile.engineType), eligible = puristEligibility(profile);
  assert.equal(setBody(profile, 'coupe'), false); assert.equal(setBody(profile, 'missing'), false);
  assert.equal(setBody(profile, 'fastback'), true); assert.equal(profile.credits, 0);
  assert.equal(setBody(profile, 'stock'), true); assert.equal(setBody(profile, 'fastback'), true); assert.equal(profile.credits, 0);
  assert.deepEqual(vehicleTune(profile.equipped, profile.engineType), tune); assert.deepEqual(puristEligibility(profile), eligible);
  assert.equal(normalizeProfile(profile).body, 'fastback');
  assert.equal(normalizeProfile({ body: 'coupe', ownedBodies: ['bad'] }).body, 'stock');
  assert.equal(CAR_BODIES.length, 4);
});
test('each body requires its season unlock and exact purchase price, including across reloads', () => {
  const expected = [['fastback', 'season-1', 10_000], ['coupe', 'season-4', 30_000], ['ravager', 'season-6', 50_000]];
  for (const [id, milestoneId, price] of expected) {
    assert.equal(CAR_BODIES.find(body => body.id === id).price, price);
    const milestone = MILESTONES.find(m => m.id === milestoneId);
    let profile = cleared(60); profile.credits = 100_000;
    const before = JSON.stringify(profile);
    assert.equal(bodyUnlocked(profile, id), false);
    assert.equal(setBody(profile, id), false, 'even a cleared season needs its milestone claimed');
    assert.equal(JSON.stringify(profile), before);
    const reward = claimMilestone(profile, milestoneId, EVENTS);
    assert.equal(reward.bodyUnlocked, id);
    assert.equal(profile.credits, 100_000 + milestone.credits);
    assert.equal(profile.ownedBodies.includes(id), false, 'claiming unlocks purchase without granting ownership');
    profile.credits = price - 1;
    profile = normalizeProfile(JSON.parse(JSON.stringify(profile)));
    assert.equal(bodyUnlocked(profile, id), true);
    assert.equal(profile.ownedBodies.includes(id), false, 'reload must not grant an unlocked body');
    const short = JSON.stringify(profile);
    assert.equal(setBody(profile, id), false);
    assert.equal(JSON.stringify(profile), short);
    profile.credits = price;
    assert.equal(setBody(profile, id), true);
    assert.equal(profile.credits, 0);
    assert.equal(profile.body, id);
    profile = normalizeProfile(JSON.parse(JSON.stringify(profile)));
    assert.equal(setBody(profile, 'stock'), true);
    assert.equal(setBody(profile, id), true);
    assert.equal(profile.credits, 0);
    assert.equal(claimMilestone(profile, milestoneId, EVENTS), null);
  }
  const fresh = normalizeProfile({ credits: 100_000 });
  for (const [id] of expected) assert.equal(setBody(fresh, id), false, 'money alone cannot bypass Career');
  assert.deepEqual(fresh.ownedBodies, ['stock']);
  assert.equal(fresh.credits, 100_000);
});
test('legacy purchased and awarded bodies remain owned and refit freely without new milestones', () => {
  for (const id of ['fastback', 'coupe', 'ravager']) {
    const spec = CAR_BODIES.find(body => body.id === id);
    for (const legacy of [{ ownedBodies: ['stock', id] }, { claimedMilestones: [spec.milestoneId] }]) {
      const profile = normalizeProfile({ ...legacy, body: id, credits: 1234 });
      assert.equal(profile.body, id);
      assert.ok(profile.ownedBodies.includes(id));
      assert.equal(setBody(profile, 'stock'), true);
      assert.equal(setBody(profile, id), true);
      assert.equal(profile.credits, 1234);
      assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(profile))), profile);
    }
  }
});
test('milestones require all ten goals in their own season and pay once across reloads', () => {
  const profile = cleared(9), milestone = MILESTONES[0];
  assert.equal(claimMilestone(profile, milestone.id, EVENTS), null);
  profile.records[9] = { rank: 2, stars: 7, course: EVENTS[9].course, time: 180 };
  assert.equal(milestoneState(profile, milestone, EVENTS).value, 9);
  profile.records[9].rank = 1;
  const reward = claimMilestone(profile, milestone.id, EVENTS);
  assert.equal(reward.bodyUnlocked, 'fastback'); assert.equal(profile.credits, 1000);
  assert.equal(claimMilestone(profile, milestone.id, EVENTS), null);
  const loaded = normalizeProfile(profile); assert.equal(claimMilestone(loaded, milestone.id, EVENTS), null);
  assert.equal(loaded.credits, 1000); assert.equal(bodyUnlocked(loaded, 'fastback'), true); assert.equal(loaded.ownedBodies.includes('fastback'), false);
});
test('star rewards count unique bits and an already-owned body does not duplicate or replace credits', () => {
  const profile = cleared(10); profile.ownedBodies.push('fastback');
  const reward = claimMilestone(profile, 'season-1', EVENTS);
  assert.equal(reward.bodyUnlocked, null); assert.equal(profile.credits, 1000);
  assert.ok(claimMilestone(profile, 'stars-30', EVENTS)); assert.equal(profile.credits, 2500);
  assert.equal(claimMilestone(profile, 'stars-90', EVENTS), null); assert.equal(claimMilestone(profile, 'unknown', EVENTS), null);
});
test('Career reset preserves purchased bodies, unpurchased unlocks, claims and sponsor progress', () => {
  const profile = cleared(60);
  claimMilestone(profile, 'season-1', EVENTS); claimMilestone(profile, 'season-4', EVENTS);
  profile.credits = 30_000; assert.equal(setBody(profile, 'coupe'), true);
  selectContract(profile, 'finish'); applySponsorResult(profile, result());
  const credits = profile.credits; resetCareerProgress(profile);
  assert.equal(profile.credits, credits); assert.equal(profile.contracts.finish, 1);
  assert.ok(profile.ownedBodies.includes('coupe')); assert.ok(profile.claimedMilestones.includes('season-1'));
  assert.equal(claimMilestone(profile, 'season-1', EVENTS), null);
  const loaded = normalizeProfile(profile); assert.deepEqual(loaded.claimedMilestones, profile.claimedMilestones);
  assert.equal(bodyUnlocked(loaded, 'fastback'), true); assert.equal(loaded.ownedBodies.includes('fastback'), false);
  loaded.credits = 10_000; assert.equal(setBody(loaded, 'fastback'), true); assert.equal(loaded.credits, 0);
});
test('one active sponsor advances only eligible completed solo races and pays automatically once', () => {
  let profile = normalizeProfile(null); assert.equal(selectContract(profile, 'finish'), true);
  for (const extra of [{ qualifying: true }, { finished: false }, { contract: 'win' }, { rank: 0 }]) assert.equal(applySponsorResult(profile, result(extra)), null);
  assert.equal(profile.contracts.finish, 0);
  assert.equal(applySponsorResult(profile, result()).paid, false);
  profile = normalizeProfile(profile); assert.equal(profile.contracts.finish, 1);
  applySponsorResult(profile, result()); assert.equal(applySponsorResult(profile, result()).paid, true);
  assert.equal(profile.credits, 900); assert.equal(profile.activeContract, null);
  assert.equal(applySponsorResult(profile, result()), null); assert.equal(selectContract(profile, 'finish'), false);
  assert.equal(normalizeProfile(profile).contracts.finish, 3);
});
test('switching contracts keeps progress and clean, launch and podium objectives check their metrics', () => {
  const profile = normalizeProfile(null);
  selectContract(profile, 'podium'); applySponsorResult(profile, result({contract:'podium',rank:4})); assert.equal(profile.contracts.podium,0);
  applySponsorResult(profile,result({contract:'podium'})); selectContract(profile,'finish'); assert.equal(profile.contracts.podium,1);
  selectContract(profile,null); assert.equal(profile.activeContract,null);
  for (const [id, fail, pass] of [['clean',{contacts:1},{contacts:0}],['launch',{perfectStart:false},{perfectStart:true}]]) {
    selectContract(profile,id); assert.equal(applySponsorResult(profile,result({contract:id,...fail})),null);
    assert.equal(applySponsorResult(profile,result({contract:id,...pass})).paid,true);
  }
  selectContract(profile,'win'); assert.equal(applySponsorResult(profile,result({contract:'win',rank:2})),null);
  applySponsorResult(profile,result({contract:'win',rank:1})); assert.equal(profile.contracts.win,1);
});
test('malformed new save fields normalize to bounded known values', () => {
  const profile = normalizeProfile({ ownedBodies:'coupe',body:'coupe',claimedMilestones:['bad','stars-30','stars-30'],contracts:{finish:Infinity,win:-1,podium:999},completedContracts:['win','win','bad'],activeContract:'win' });
  assert.deepEqual(profile.claimedMilestones,['stars-30']); assert.deepEqual(profile.completedContracts,['win']);
  assert.equal(profile.activeContract,null); assert.equal(profile.contracts.finish,0); assert.equal(profile.contracts.win,2); assert.equal(profile.contracts.podium,1);
  assert.deepEqual(profile.ownedBodies,['stock']);
});
test('replay ring is bounded, clones its input and interpolates after wraparound without changing source state', () => {
  const recorder=createReplayRecorder({seconds:2,hz:2}), pose=Array(29).fill(0); pose[10]=1;
  for(let time=0;time<=10;time+=.5){pose[0]=time*10;recorder.record(time,[pose]);}
  pose[0]=999;
  assert.equal(recorder.size,5);assert.equal(recorder.start,8);assert.equal(recorder.end,10);
  assert.equal(recorder.sample(8.25)[0][0],82.5);assert.equal(recorder.sample(-1)[0][0],80);assert.equal(recorder.sample(99)[0][0],100);
  const before=recorder.sample(9);before[0][0]=-7;assert.equal(recorder.sample(9)[0][0],90);
});
test('replay sampling handles empty/single frames, ignores backwards time, and rotates over the short angle', () => {
  const recorder=createReplayRecorder({hz:10});assert.equal(recorder.sample(0),null);
  const a=Array(29).fill(0);a[3]=Math.PI-.1;a[10]=1;recorder.record(0,[a]);assert.equal(recorder.sample(10)[0][10],1);
  const b=[...a];b[3]=-Math.PI+.1;b[10]=0;recorder.record(.1,[b]);recorder.record(.05,[b]);assert.equal(recorder.size,2);
  assert.ok(Math.abs(recorder.sample(.05)[0][3]-Math.PI)<1e-6);assert.equal(recorder.sample(.05)[0][10],1);assert.equal(recorder.sample(.1)[0][10],0);
  assert.ok(Math.abs(replayAngle(Math.PI-.1,-Math.PI+.1,.5)-Math.PI)<1e-9);
});
test('full-race recordings retain the start and final pose while keeping long sessions within capacity', () => {
  const recorder = createReplayRecorder({ seconds: 2, hz: 4, preserveStart: true });
  const pose = Array(29).fill(0);
  for (let time = 0; time <= 100; time += .25) { pose[0] = time * 2; recorder.record(time, [pose]); }
  pose[0] = 201; recorder.record(100.5, [pose], true);
  assert.ok(recorder.size <= recorder.capacity); assert.equal(recorder.start, 0); assert.equal(recorder.end, 100.5);
  assert.equal(recorder.sample(0)[0][0], 0); assert.equal(recorder.sample(100.5)[0][0], 201);
  assert.ok(Math.abs(recorder.sample(37.5)[0][0] - 75) < 1e-6);
});
