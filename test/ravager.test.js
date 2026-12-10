import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bakeStatic } from '../src/art.js';
import { CAR_BODIES, bodySpec, setBody } from '../src/bodies.js';
import { claimMilestone } from '../src/driver-progress.js';
import { EVENTS, normalizeProfile, resetCareerProgress, setPart, vehicleTune } from '../src/profile.js';
import { enterPuristSpec, puristEligibility, restorePuristSetup } from '../src/purist.js';
import { makeRavagerBody, addRavagerBrakes, addRavagerWheel, ravagerSection } from '../src/ravager.js';

const seasonSix = () => normalizeProfile({ records: EVENTS.map(event => event.season === 6 ? { rank: 1, stars: 7, course: event.course, time: 200 } : null) });

test('Ravager requires all ten Season 6 targets and its claimed milestone before a 50,000 DC purchase', () => {
  assert.equal(CAR_BODIES.length, 4);
  assert.equal(CAR_BODIES.at(-1).id, 'ravager');
  assert.equal(CAR_BODIES.some(body => body.id === 'vesper'), false);
  const profile = seasonSix(); profile.credits = 9999999; profile.records[59].rank = 2;
  assert.equal(setBody(profile, 'ravager'), false);
  assert.equal(profile.credits, 9999999);
  assert.equal(bodySpec('ravager').price, 50_000);
  assert.equal(claimMilestone(profile, 'season-6', EVENTS), null);
  profile.records[59].rank = 1;
  const reward = claimMilestone(profile, 'season-6', EVENTS);
  assert.equal(reward.bodyUnlocked, 'ravager');
  assert.equal(profile.ownedBodies.includes('ravager'), false);
  assert.equal(reward.credits, 6000);
  const credits = profile.credits;
  assert.equal(claimMilestone(profile, 'season-6', EVENTS), null);
  assert.equal(setBody(profile, 'ravager'), true);
  assert.equal(profile.credits, credits - 50_000);
  resetCareerProgress(profile);
  assert.ok(profile.ownedBodies.includes('ravager'));
});

test('retired body owners and existing Season 6 claims migrate without losing selection or paying twice', () => {
  for (const raw of [
    { body: 'vesper', ownedBodies: ['stock', 'vesper'] },
    { body: 'vesper', claimedMilestones: ['season-6'] },
    { body: 'ravager', claimedMilestones: ['season-6'] },
  ]) {
    const profile = normalizeProfile({ ...raw, credits: 3210, palette: 2, number: '81', owned: { engine: 3 }, equipped: { engine: 2 } });
    assert.equal(profile.body, 'ravager');
    assert.equal(profile.ownedBodies.includes('vesper'), false);
    assert.ok(profile.ownedBodies.includes('ravager'));
    assert.equal(profile.credits, 3210);
    assert.equal(profile.palette, 2);
    assert.equal(profile.number, '81');
    assert.equal(profile.equipped.engine, 2);
    assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(profile))), profile);
  }
  const claimed = normalizeProfile({ claimedMilestones: ['season-6'], credits: 3210 });
  assert.ok(claimed.ownedBodies.includes('ravager'));
  assert.equal(claimMilestone(claimed, 'season-6', EVENTS), null);
  assert.equal(claimed.credits, 3210);
});

test('retired factory orange migrates once while later and custom paint choices remain', () => {
  const legacy = { body: 'vesper', palette: 9, credits: 3210, claimedMilestones: ['season-6'] };
  const profile = normalizeProfile(legacy);
  assert.equal(profile.palette, 0);
  assert.equal(profile.body, 'ravager');
  assert.equal(normalizeProfile({ ...profile, palette: 9 }).palette, 9);
  assert.equal(normalizeProfile({ ...legacy, palette: 2 }).palette, 2);
  assert.equal(normalizeProfile({ ...legacy, vesperLiveryVersion: 1 }).palette, 9);
});

test('Ravager keeps its maximum aero without granting other bodies parts or changing Purist rules', () => {
  let profile = normalizeProfile({ body: 'ravager', credits: 10000, claimedMilestones: ['season-6'], owned: { aero: 2 }, equipped: { aero: 1 } });
  const owned = structuredClone(profile.owned), equipped = structuredClone(profile.equipped), credits = profile.credits;
  const tune = () => vehicleTune({ ...profile.equipped, body: profile.body }, profile.engineType);
  assert.equal(tune().aero, 7);
  for (const level of [0, 1, 3, 7]) assert.equal(setPart(profile, 'aero', level), false);
  assert.deepEqual(profile.owned, owned); assert.deepEqual(profile.equipped, equipped); assert.equal(profile.credits, credits);
  profile = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  assert.equal(tune().aero, 7);
  assert.ok(setBody(profile, 'stock')); assert.equal(tune().aero, 1);
  assert.ok(setBody(profile, 'ravager')); assert.equal(tune().aero, 7);
  const stockParts = normalizeProfile({ body: 'ravager', claimedMilestones: ['season-6'] });
  assert.equal(puristEligibility(stockParts).eligible, true);
  assert.equal(enterPuristSpec(stockParts).eligible, true);
  assert.equal(restorePuristSetup(stockParts), true);
  assert.ok(setBody(stockParts, 'stock')); assert.equal(puristEligibility(stockParts).eligible, false);
});

test('new stock-car model renders finite geometry with a full cabin, hood, four brake strips and six-spoke wheels', () => {
  const material = new THREE.MeshStandardMaterial();
  const art = { carbon: material, dark: material, silver: material };
  const shell = new THREE.Group(), brakes = new THREE.Group(), wheel = new THREE.Group();
  makeRavagerBody(shell, { number: '27' }, art, material.clone(), material.clone(), material.clone(), 7);
  addRavagerBrakes(brakes, material);
  addRavagerWheel(wheel, -1, art, '#dcff52');
  assert.ok(shell.getObjectByName('ravager-stock-car-cabin'));
  assert.ok(shell.getObjectByName('ravager-cowl-induction'));
  assert.ok(shell.getObjectByName('ravager-race-wing'));
  assert.equal(brakes.children.length, 4);
  assert.equal(shell.getObjectByName('ravager-windshield').material.transparent, false);
  assert.ok(ravagerSection(-1.39).height > 1.1);
  assert.ok(ravagerSection(1.39).width > ravagerSection(0).width);
  shell.add(brakes, wheel);
  let triangles = 0;
  shell.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const attribute of Object.values(mesh.geometry.attributes)) for (const value of attribute.array) assert.ok(Number.isFinite(value));
    const count = mesh.geometry.attributes.position.count;
    triangles += (mesh.geometry.index?.count ?? count) / 3;
    if (mesh.geometry.index) for (const index of mesh.geometry.index.array) assert.ok(index < count);
  });
  assert.ok(triangles > 5000 && triangles < 25000, `triangle budget: ${triangles}`);
  bakeStatic(shell);
  assert.ok(shell.children.length < 24, `material batches: ${shell.children.length}`);
});
