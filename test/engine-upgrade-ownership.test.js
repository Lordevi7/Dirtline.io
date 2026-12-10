import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfile, setEngine, setPart } from '../src/profile.js';
test('engine stages belong to each engine, migrate only the fitted engine, and survive round trips', () => {
  const p = normalizeProfile({ credits: 999999, ownedEngines: ['inline', 'v'], owned: { engine: 3, aero: 2 }, equipped: { engine: 2, aero: 1 } });
  assert.equal(setEngine(p, 'v'), true); assert.equal(p.owned.engine, 0); assert.equal(p.equipped.engine, 0);
  assert.equal(p.equipped.aero, 1);
  const before = p.credits; assert.equal(setPart(p, 'engine', 1), true); assert.equal(p.credits, before - 700);
  setEngine(p, 'inline'); assert.equal(p.owned.engine, 3); assert.equal(p.equipped.engine, 2);
  const restored = normalizeProfile(JSON.parse(JSON.stringify(p))); setEngine(restored, 'v');
  assert.equal(restored.owned.engine, 1); assert.equal(restored.equipped.engine, 1);
  setEngine(restored, 'flat'); assert.equal(restored.equipped.engine, 0);
});
